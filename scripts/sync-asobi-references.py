#!/usr/bin/env python3
"""Sync deep links, Schema.org data and the two existing text indexes from public content."""
import argparse
import html
import json
import re
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "my-webservice" / "asobi-pocket"
BASE = "https://katakatalab.com/asobi-pocket/"
SEO = BASE + "seo/"
CLASSROOM = "classroom-recreation-games.html"
PLANS = {
    "時間別の使い分け": "time-plans",
    "20・30・40人での班分けの例": "group-sizes",
    "先生が投影してもよい画面・隠す画面": "screen-sharing",
    "教室での注意": "participation",
}
GROUPS = {"main": "ゲーム", "U": "常設ツール", "C": "定番ルール", "merged": "統合済みの入口"}
PARENTS = {"two-choices": "talk-gacha", "yamanote-game": "rhythm-box",
           "magical-banana": "rhythm-box", "doremi-song": "rhythm-box"}
LD = re.compile(r'(<script\b[^>]*application/ld\+json[^>]*>)(.*?)(</script>)', re.S)
HEADING = re.compile(r'(<h([234])\b[^>]*>)(.*?)(</h\2>)', re.S)
TABLE = re.compile(r'(<table\b[^>]*>)(.*?)(</table>)', re.S)
ANSWER = re.compile(r'(<div\b[^>]*class="seo-answer-box"[^>]*>)(.*?)</div>', re.S)


def read(path):
    return (APP / path).read_text(encoding="utf-8")


def plain(fragment):
    text = re.sub(r"<[^>]*>", "", re.sub(r"<br\s*/?>", " ", fragment))
    return " ".join(html.unescape(text).split())


def documents(source):
    blocks = [json.loads(m[2]) for m in LD.finditer(source)]
    nodes = {n["@type"]: n for doc in blocks
             for n in (doc if isinstance(doc, list) else doc.get("@graph", [doc]))}
    return blocks, nodes


def render(source, blocks):
    it = iter(blocks)

    def encode(m):
        block = next(it)
        if m[2].startswith("\n  {"):
            data = "\n  " + json.dumps(block, ensure_ascii=False, indent=2).replace("\n", "\n  ") + "\n  "
        else:
            data = json.dumps(block, ensure_ascii=False, separators=(",", ":"))
        return m[1] + data.replace("<", r"\u003c") + m[3]

    return LD.sub(encode, source)


def anchor(tag, slug):
    found = re.search(r'\sid="([^"]+)"', tag)
    if found:
        return tag, found[1]
    return tag[:-1] + ' id="' + slug + '">', slug


def game_ref(g):
    url = BASE + "#game/" + g["id"]
    kind = {"U": "WebApplication", "merged": "Thing"}.get(g["section"], "Game")
    return {"@type": kind, "@id": url, "url": url, "name": g["title"]}


def details(g, games):
    if g["section"] == "merged":
        return "統合先：" + games[PARENTS[g["id"]]]["title"]
    low, high = g["minPlayers"], g["maxPlayers"]
    players = f"{low}人〜" if high == 99 else (f"{low}人" if high == low else f"{low}〜{high}人")
    return f'{players}、{g["duration"]}。準備：{g["preparation"]}'


def catalog_item(g, games):
    ref = game_ref(g)
    ref["description"] = details(g, games)
    if ref["@type"] == "Game":
        players = {"@type": "QuantitativeValue", "minValue": g["minPlayers"]}
        if g["maxPlayers"] != 99:  # 99 is the application's open-ended range marker.
            players["maxValue"] = g["maxPlayers"]
        ref["numberOfPlayers"] = players
    return ref


def enrich_guide(source, filename, games):
    blocks, nodes = documents(source)
    article = nodes["Article"]
    url = article["url"]
    if url != SEO + filename or article["mainEntityOfPage"] != url:
        raise ValueError(f"Unexpected canonical: {filename}")
    parts = []

    def part(name, slug, kind="WebPageElement"):
        link = url + "#" + slug
        parts.append({"@type": kind, "@id": link, "name": name, "url": link})

    answer, = ANSWER.finditer(source)
    tag, slug = anchor(answer[1], "answer")
    source = source.replace(answer[1], tag, 1)
    part(plain(re.search(r"<strong>(.*?)</strong>", answer[2], re.S)[1]), slug)
    summary = plain(re.search(r"<p>(.*?)</p>", answer[2], re.S)[1])
    # The older offline guide counts legacy entry points as individual games.
    # Quote the travel examples instead of repeating that count.
    if "全32ゲーム" in summary:
        summary = summary.partition("。")[2]
    if not summary:
        raise ValueError(f"No summary: {filename}")

    questions = nodes["FAQPage"]["mainEntity"]
    headings = {q["name"]: (i, q) for i, q in enumerate(questions, 1)}
    plans = PLANS.copy() if filename == CLASSROOM else {}

    def heading(m):
        name = plain(m[3])
        if name in headings:
            index, question = headings.pop(name)
            tag, slug = anchor(m[1], f"question-{index}")
            question["url"] = url + "#" + slug
        elif name in plans:
            tag, slug = anchor(m[1], plans.pop(name))
            part(name, slug)
        else:
            return m[0]
        return tag + m[3] + m[4]

    source = HEADING.sub(heading, source)
    if headings or plans:
        raise ValueError(f"Unmatched headings in {filename}: {headings.keys()}, {plans.keys()}")
    table_titles = iter((i, plain(list(HEADING.finditer(source, 0, m.start()))[-1][3]))
                        for i, m in enumerate(TABLE.finditer(source), 1))

    def table(m):
        index, name = next(table_titles)
        tag, slug = anchor(m[1], f"table-{index}")
        part(name, slug, "Table")
        rows = re.sub(r"<thead\b.*?</thead>", lambda h: h[0].replace("<th>", '<th scope="col">'), m[2], flags=re.S)
        return tag + rows + m[3]

    source = TABLE.sub(table, source)
    ids = re.findall(r'\sid="([^"]+)"', source)
    for link in parts + questions:
        fragment = link["url"].split("#")[1]
        if ids.count(fragment) != 1:
            raise ValueError(f"Missing or duplicate target: {link['url']}")
    links = dict.fromkeys(re.findall(r'<a\b[^>]*href="(?:\.\./|'+re.escape(BASE)+r')#game/([\w-]+)', source))
    if not links:
        raise ValueError(f"No game links: {filename}")
    article.update({"@id": url + "#article", "abstract": summary, "hasPart": parts,
                    "mentions": [game_ref(games[key]) for key in links]})
    return render(source, blocks), article, questions


def classroom_extract(source, slug):
    section = source.split(f'id="{slug}">', 1)[1].split("</section>", 1)[0]
    result = []
    for m in re.finditer(r'<(p|tr|li)\b[^>]*>(.*?)</\1>', section, re.S):
        if m[1] == "tr":
            row = [plain(cell) for cell in re.findall(r'<t[hd]\b[^>]*>(.*?)</t[hd]>', m[2], re.S)]
            result.append(" / ".join(row))
        else:
            result.append(plain(m[2]))
    if not result:
        raise ValueError(f"No classroom details for {slug}")
    return result


def references(games, home, groups, guides, classroom, full):
    lines = ["# あそびポケット (Asobi Pocket)" + (" — 遊び方とよくある質問" if full else ""),
             "", "> " + home["WebSite"]["description"], "",
             f"- [あそびポケット]({BASE}) — KatakataLab / 日本語",
             f"- [特集一覧]({SEO}) — {len(guides)}記事",
             f"- [遊び方とよくある質問]({BASE}llms-full.txt)" if not full else f"- [概要]({BASE}llms.txt)",
             f"- [プライバシーポリシー]({BASE}privacy.html)", f"- [利用規約]({BASE}terms.html)", ""]
    for q in home["FAQPage"]["mainEntity"]:
        lines.append(f'- {q["name"]}　{q["acceptedAnswer"]["text"]}')
    lines.extend(["- NGワードゲームの準備：" + games["ng-word"]["preparation"], "",
                  "## 教室レク", "", f'[教室レクの比較表]({SEO}{CLASSROOM}#table-1)', ""])
    for title, slug in PLANS.items():
        lines.append(f'{"### " if full else "- "}[{title}]({SEO}{CLASSROOM}#{slug})')
        if full:
            lines.extend([""] + ["- " + row for row in classroom_extract(classroom, slug)] + [""])
    lines.extend(["", "## 場面から選ぶ", ""])
    for key in ["two-player-games", "three-player-games", "four-player-games", "large-group-games",
                "seated-games", "quiet-games", "icebreaker-games", "online-call-games", "no-wifi-offline-games"]:
        article, _ = guides[key + ".html"]
        lines.append(f'- [{article["headline"]}]({article["url"]}#answer) — {article["abstract"]}')
    lines.extend(["", "## 遊びと進行ツール", "",
                  "人数と時間は目安です。統合済みの入口は独立したゲームとして数えていません。"])
    for section, title in GROUPS.items():
        group = [g for g in games.values() if g["section"] == section]
        lines.extend(["", f"### {title}（{len(group)}件）", ""])
        for g in group:
            url = game_ref(g)["url"]
            lines.append(f'- [{g["title"]}]({url}) — {details(g, games)}')
            if full and section != "merged":
                lines.append("  - " + plain(g["catchphrase"]))
    for group, filenames in groups:
        lines.extend(["", "## " + group, ""])
        for filename in filenames:
            article, questions = guides[filename]
            label = f'[{article["headline"]}]({article["url"]})'
            if not full:
                lines.append("- " + label)
                continue
            lines.extend(["### " + label, "", f'記事の更新日 {article["dateModified"]}', "",
                          f'[先に結論]({article["hasPart"][0]["url"]})　{article["abstract"]}', ""])
            for part in article["hasPart"]:
                if part["@type"] == "Table":
                    lines.append(f'- [{part["name"]}]({part["url"]})')
                    if filename == "one-night-werewolf-guide.html":
                        for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', read("seo/" + filename), re.S):
                            lines.append("  - " + " / ".join(plain(c) for c in re.findall(r'<t[hd]\b[^>]*>(.*?)</t[hd]>', row, re.S)))
            for q in questions:
                answer = q["acceptedAnswer"]["text"]
                if "全32ゲーム" in answer:
                    # The home FAQ distinguishes saved games from pages that need a connection.
                    offline = next(q for q in home["FAQPage"]["mainEntity"] if "電波" in q["name"])
                    answer = offline["acceptedAnswer"]["text"] + f"（[トップのFAQ]({BASE}#faq-title)）"
                lines.append(f'- [{q["name"]}]({q["url"]})　{answer}')
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)) + "\n"


def build():
    data = read("data/games.js").split("GAMES_DATA = ", 1)[1].lstrip()
    games = {g["id"]: g for g in json.JSONDecoder().raw_decode(data)[0]}
    if set(g["section"] for g in games.values()) != set(GROUPS):
        raise ValueError("Game categories changed")
    output = {}
    source = read("index.html")
    blocks, home = documents(source)
    items = home["ItemList"]["itemListElement"]
    if [item["url"] for item in items] != [game_ref(g)["url"] for g in games.values()]:
        raise ValueError("Sync the home ItemList with games.js first")
    for item, g in zip(items, games.values()):
        item["item"] = catalog_item(g, games)
    output["index.html"] = render(source, blocks)

    hub = read("seo/index.html")
    blocks, nodes = documents(hub)
    groups = []
    for heading, links in re.findall(r'<h2\b[^>]*>(.*?)</h2>(.*?)(?=<h2\b|$)', hub, re.S):
        files = re.findall(r'<a\b[^>]*href="([\w-]+\.html)"', links)
        if files:
            groups.append((plain(heading), files))
    filenames = [f for _, files in groups for f in files]
    articles = nodes["CollectionPage"]["mainEntity"]["itemListElement"]
    if len(set(filenames)) != len(articles) or {SEO + f for f in filenames} != {a["url"] for a in articles}:
        raise ValueError("Guide links do not match the collection")
    guides = {}
    for item in articles:
        filename = item["url"][len(SEO):]
        path = "seo/" + filename
        output[path], article, questions = enrich_guide(read(path), filename, games)
        guides[filename] = (article, questions)
        item["item"] = {"@type": "Article", "@id": article["@id"], "url": article["url"],
                        "headline": article["headline"], "dateModified": article["dateModified"]}
    output["seo/index.html"] = render(hub, blocks)
    for name in ["llms.txt", "llms-full.txt"]:
        output[name] = references(games, home, groups, guides, output["seo/" + CLASSROOM], name == "llms-full.txt")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    changed = []
    for path, text in build().items():
        if read(path) != text:
            changed.append(path)
            if not args.check:
                (APP / path).write_bytes(text.encode("utf-8"))
    if changed and args.check:
        raise SystemExit("Run python scripts/sync-asobi-references.py to refresh:\n" + "\n".join(changed))
    print(f"Guide reference files changed: {len(changed)}")
