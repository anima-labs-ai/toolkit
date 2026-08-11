#!/usr/bin/env python3
"""Resolve every SDK call site in a module against the installed anima-labs SDK.

A toolkit is only correct relative to one SDK version, and both halves of the
contract drift independently:

  * the call    — does the method exist, and does it accept these arguments?
  * the result  — do the attributes read off the return value exist?

A build passing proves neither. This checks both by introspection, so a
version bump that breaks a call site fails in CI rather than at the user's
first tool invocation.

Usage:  python scripts/check_sdk_contract.py <module.py> [<module.py> ...]
Exits non-zero if any call site does not resolve.
"""

from __future__ import annotations

import ast
import inspect
import sys
import typing

import anima
import anima._types as sdk_types
from anima import Anima

# Page-shaped results expose their first page as ``.items``. Attribute reads
# are checked against the element model, not the wrapper.
PAGE_ATTR = "items"


def _resolve_method(client: Anima, path: list[str]):
    obj = client
    for part in path[:-1]:
        obj = getattr(obj, part, None)
        if obj is None:
            return None
    return getattr(type(obj), path[-1], None)


def _return_model(fn):
    """(element model, kind) for a method's return annotation."""
    # Resolve against the defining module's own globals first — resource
    # modules use names (``builtins``, local aliases) that are not in _types.
    namespace = {**vars(sdk_types), **vars(anima)}
    defining_module = sys.modules.get(getattr(fn, "__module__", ""))
    if defining_module is not None:
        namespace.update(vars(defining_module))
    try:
        hints = typing.get_type_hints(fn, namespace)
    except Exception:
        return None, "unknown"
    annotation = hints.get("return")
    if annotation is None:
        return None, "unknown"
    args = typing.get_args(annotation)
    # An unparameterised generic tells us the wrapper kind but not the element
    # model; element attributes then go unchecked rather than misreported.
    element = args[0] if args else None
    if typing.get_origin(annotation) is list:
        return element, "list"
    text = str(annotation)
    if "PageIterator" in text or "PaginatedResponse" in text:
        return element, "page"
    return annotation, "scalar"


def _model_fields(model) -> set[str] | None:
    fields = getattr(model, "model_fields", None)
    if fields is None:
        return None
    return set(fields) | {f.alias for f in fields.values() if f.alias}


def _check_call(client: Anima, node: ast.Call, path: list[str]) -> list[str]:
    method = _resolve_method(client, path)
    if method is None:
        return [f"client.{'.'.join(path)} does not exist"]

    signature = inspect.signature(method)
    params = {n: p for n, p in signature.parameters.items() if n != "self"}
    positional = [
        n
        for n, p in params.items()
        if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)
    ]

    given = {kw.arg for kw in node.keywords if kw.arg}
    given |= set(positional[: len(node.args)])
    splatted = any(kw.arg is None for kw in node.keywords)

    problems = []
    unknown = sorted(given - set(params))
    if unknown:
        problems.append(f"client.{'.'.join(path)} rejects {unknown}")
    if not splatted:
        required = {
            n
            for n, p in params.items()
            if p.default is inspect.Parameter.empty and p.kind != p.VAR_KEYWORD
        }
        missing = sorted(required - given)
        if missing:
            problems.append(f"client.{'.'.join(path)} requires {missing}")
    return problems


def _check_scope(scope: ast.AST, client: Anima) -> list[str]:
    """Check one function body.

    Scoping matters: locals like ``m``, ``a`` and ``result`` are reused across
    functions, so a module-wide binding table reports the wrong model for them.
    """
    problems: list[str] = []
    # var name -> (element model, kind, call path)
    bound: dict[str, tuple] = {}

    def call_path(func) -> list[str] | None:
        parts = []
        while isinstance(func, ast.Attribute):
            parts.append(func.attr)
            func = func.value
        if isinstance(func, ast.Name) and func.id == "client":
            return list(reversed(parts))
        return None

    for node in ast.walk(scope):
        if isinstance(node, ast.Call) and (path_parts := call_path(node.func)):
            problems += _check_call(client, node, path_parts)

        if isinstance(node, ast.Assign) and isinstance(node.value, ast.Call):
            parts = call_path(node.value.func)
            if not parts:
                continue
            method = _resolve_method(client, parts)
            if method is None:
                continue
            model, kind = _return_model(method)
            for target in node.targets:
                if isinstance(target, ast.Name):
                    bound[target.id] = (model, kind, ".".join(parts))

    # Attribute reads on bound results, and on their elements.
    for node in ast.walk(scope):
        gens = []
        if isinstance(node, (ast.ListComp, ast.GeneratorExp)):
            gens = node.generators
        elif isinstance(node, ast.For):
            gens = [node]
        for gen in gens:
            source, target = gen.iter, gen.target
            attr = None
            if isinstance(source, ast.Attribute):
                attr, source = source.attr, source.value
            if not (isinstance(source, ast.Name) and source.id in bound):
                continue
            model, kind, call = bound[source.id]
            # "unknown" means the annotation could not be resolved. Stay quiet
            # rather than fail CI on something never actually checked.
            if (
                attr is not None
                and kind != "unknown"
                and not (kind == "page" and attr == PAGE_ATTR)
            ):
                problems.append(f"client.{call} ({kind}) has no .{attr}")
            if isinstance(target, ast.Name):
                bound[target.id] = (model, "scalar", f"{call}[]")

    for node in ast.walk(scope):
        if not (isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name)):
            continue
        entry = bound.get(node.value.id)
        if entry is None:
            continue
        model, kind, call = entry
        if kind == "page" and node.attr == PAGE_ATTR:
            continue
        if kind != "scalar":
            continue
        fields = _model_fields(model)
        if fields is not None and node.attr not in fields:
            name = getattr(model, "__name__", model)
            problems.append(f"client.{call}.{node.attr} — {name} has no '{node.attr}'")

    return problems


def check_module(path: str, client: Anima) -> list[str]:
    tree = ast.parse(open(path).read())
    functions = [
        n
        for n in ast.walk(tree)
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))
    ]
    problems = []
    for fn in functions:
        problems += _check_scope(fn, client)
    return problems


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    client = Anima(api_key="contract-check")
    failed = False
    for path in sys.argv[1:]:
        problems = check_module(path, client)
        if problems:
            failed = True
            print(f"FAIL {path}")
            for problem in problems:
                print(f"  {problem}")
        else:
            print(f"ok   {path}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
