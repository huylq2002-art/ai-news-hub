import json

import pytest

import validate_data


@pytest.mark.parametrize(
    ("break_data", "expected"),
    [
        (lambda data: data["items"][0].pop("summary"), "$.items[0]"),
        (lambda data: data["items"].append(data["items"][0]), "$.items[2].id"),
        (lambda data: data["items"].reverse(), "$.items[1].published_at"),
    ],
)
def test_rejects_broken_news_files(tmp_path, monkeypatch, capsys, existing_news, break_data, expected):
    break_data(existing_news)
    path = tmp_path / "broken-news.json"
    path.write_text(json.dumps(existing_news), encoding="utf-8")
    monkeypatch.setattr(validate_data, "NEWS_PATH", path)

    assert validate_data.main() == 1
    error = capsys.readouterr().err
    assert "broken-news.json" in error
    assert expected in error


def test_rejects_unknown_tool_category(tmp_path, monkeypatch, capsys):
    data = validate_data.read_json(validate_data.TOOLS_PATH)
    data["tools"][0]["categories"] = ["missing"]
    path = tmp_path / "broken-tools.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    monkeypatch.setattr(validate_data, "TOOLS_PATH", path)

    assert validate_data.main() == 1
    error = capsys.readouterr().err
    assert "$.tools[0].categories[0]: unknown category" in error
