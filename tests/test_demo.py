from tools.update_demo import PAGE, example_html


def test_published_example_matches_parser():
    assert example_html() in PAGE.read_text(encoding="utf-8")
