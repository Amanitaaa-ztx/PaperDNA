from tools.update_demo import DATA, browser_data


def test_published_example_and_categories_are_current():
    assert DATA.read_text(encoding="utf-8") == browser_data(), "Run python -m tools.update_demo"
