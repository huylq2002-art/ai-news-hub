"""Validate the published JSON files and checks that span multiple records."""

import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator


ROOT = Path(__file__).resolve().parent.parent
NEWS_PATH = ROOT / "data" / "news.json"
TOOLS_PATH = ROOT / "data" / "tools.json"
NEWS_SCHEMA = ROOT / "schemas" / "news.schema.json"
TOOLS_SCHEMA = ROOT / "schemas" / "tools.schema.json"


class DataError(ValueError):
    """A data or schema error with the file and affected JSON path."""


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise DataError(f"{path}: line {error.lineno}, column {error.colno}: {error.msg}") from error
    except (OSError, UnicodeError) as error:
        raise DataError(f"{path}: $: {error}") from error


def validate_schema(data, path, schema_path):
    schema = read_json(schema_path)
    validator = Draft202012Validator(schema, format_checker=Draft202012Validator.FORMAT_CHECKER)
    error = next(validator.iter_errors(data), None)
    if error is not None:
        raise DataError(f"{path}: {error.json_path}: {error.message}")


def unique_ids(data, key, path):
    ids = set()
    for index, item in enumerate(data[key]):
        item_id = item["id"]
        if item_id in ids:
            raise DataError(f"{path}: $.{key}[{index}].id: duplicate ID {item_id!r}")
        ids.add(item_id)
    return ids


def validate_news(data, path):
    validate_schema(data, path, NEWS_SCHEMA)
    unique_ids(data, "items", path)

    # The schema uses fixed-width UTC timestamps, so string order is time order.
    for index, (earlier, later) in enumerate(zip(data["items"], data["items"][1:]), start=1):
        if later["published_at"] > earlier["published_at"]:
            raise DataError(f"{path}: $.items[{index}].published_at: news must be sorted newest first")


def validate_tools(data, path):
    validate_schema(data, path, TOOLS_SCHEMA)
    categories = unique_ids(data, "categories", path)
    unique_ids(data, "tools", path)

    for index, tool in enumerate(data["tools"]):
        for category_index, category in enumerate(tool["categories"]):
            if category not in categories:
                raise DataError(
                    f"{path}: $.tools[{index}].categories[{category_index}]: unknown category {category!r}"
                )


def main():
    failed = False
    for path, validate in ((NEWS_PATH, validate_news), (TOOLS_PATH, validate_tools)):
        try:
            validate(read_json(path), path)
        except DataError as error:
            print(error, file=sys.stderr)
            failed = True
        else:
            print(f"Validated {path.relative_to(ROOT)}")
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
