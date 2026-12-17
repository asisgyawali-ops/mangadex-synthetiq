/* Synthetiq Books community source: MangaDex (safe-rated catalogue only).
 * MangaDex API policy: credit MangaDex and scanlation groups; no ads or paid services.
 * Group removal requests must be honored by maintaining the removal list described in README.md.
 */
(() => {
  "use strict";

  const API = "https://api.mangadex.org";
  const SITE = "https://mangadex.org";
  const PAGE_SIZE = 20;
  const CHAPTER_PAGE_SIZE = 100;
  const MAX_PAGES = 50;
  const SAFE_RATINGS = ["safe"];
  const LANGUAGES = ["en"];

  // Keep this list current if an active scanlation group requests removal.
  // IDs are MangaDex group UUIDs. Do not remove a group from this list without
  // confirming that its removal request has been withdrawn.
  const REMOVED_GROUP_IDS = [];

  function textOf(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function firstTitle(attributes) {
    const titles = attributes && attributes.title ? attributes.title : {};
    return textOf(titles.en) || textOf(titles[Object.keys(titles)[0]]) || "Untitled manga";
  }

  function descriptionOf(attributes) {
    const descriptions = attributes && attributes.description ? attributes.description : {};
    return textOf(descriptions.en) || textOf(descriptions[Object.keys(descriptions)[0]]);
  }

  function queryString(params) {
    return Object.keys(params).map((key) => {
      const value = params[key];
      if (Array.isArray(value)) {
        return value.map((entry) => encodeURIComponent(key) + "=" + encodeURIComponent(String(entry))).join("&");
      }
      return encodeURIComponent(key) + "=" + encodeURIComponent(String(value));
    }).filter(Boolean).join("&");
  }

  async function getJSON(path, params) {
    if (typeof globalThis.fetchv2 !== "function") {
      throw new Error("Synthetiq network bridge fetchv2 is unavailable.");
    }
    const suffix = params ? queryString(params) : "";
    const url = API + path + (suffix ? "?" + suffix : "");
    const response = await globalThis.fetchv2(
      url,
      { "User-Agent": "SynthetiqBooks-MangaDex/1.0 (https://synthetiq.uk/books/docs)" },
      "GET",
      null,
      { timeoutMilliseconds: 15000 }
    );
    if (response && typeof response.status === "number" && response.status >= 400) {
      throw new Error("MangaDex API returned HTTP " + response.status + ".");
    }
    if (response && typeof response.json === "function") return await response.json();
    if (response && typeof response.text === "function") return JSON.parse(await response.text());
    if (response && typeof response.body === "string") return JSON.parse(response.body);
    if (response && response.data && typeof response.data === "object") return response.data;
    throw new Error("MangaDex returned an unsupported response format.");
  }

  function coverURL(manga) {
    const relationships = manga && manga.relationships ? manga.relationships : [];
    const cover = relationships.find((relationship) => relationship.type === "cover_art");
    const filename = cover && cover.attributes ? textOf(cover.attributes.fileName) : "";
    return filename ? "https://uploads.mangadex.org/covers/" + manga.id + "/" + encodeURIComponent(filename) + ".256.jpg" : undefined;
  }

  function safeManga(item) {
    const rating = item && item.attributes ? item.attributes.contentRating : "";
    return SAFE_RATINGS.includes(rating);
  }

  function mangaRecord(item) {
    const attributes = item.attributes || {};
    return {
      id: item.id,
      title: firstTitle(attributes),
      href: SITE + "/title/" + item.id,
      image: coverURL(item)
    };
  }

  function feedOrder(feed) {
    if (feed === "__feed:popular") return { "order[followedCount]": "desc" };
    if (feed === "__feed:latest") return { "order[latestUploadedChapter]": "desc" };
    return { "order[relevance]": "desc" };
  }

  async function searchResults(query, page) {
    const requestedPage = Number.isFinite(Number(page)) ? Math.max(1, Math.floor(Number(page))) : 1;
    const offset = (requestedPage - 1) * PAGE_SIZE;
    const isFeed = query === "__feed:popular" || query === "__feed:latest";
    const params = Object.assign({
      limit: PAGE_SIZE,
      offset,
      "contentRating[]": SAFE_RATINGS,
      "includes[]": ["cover_art"],
      "hasAvailableChapters": "true",
      "availableTranslatedLanguage[]": LANGUAGES
    }, feedOrder(query));
    if (!isFeed && textOf(query)) params.title = textOf(query);
    const payload = await getJSON("/manga", params);
    const data = Array.isArray(payload && payload.data) ? payload.data : [];
    const items = data.filter(safeManga).map(mangaRecord);
    const total = Number(payload && payload.total);
    return { items, hasMore: Number.isFinite(total) ? offset + data.length < total : data.length === PAGE_SIZE };
  }

  async function extractDetails(id) {
    const payload = await getJSON("/manga/" + encodeURIComponent(id), {
      "includes[]": ["author", "artist", "cover_art", "tag"]
    });
    const manga = payload && payload.data;
    if (!manga || !manga.attributes || !safeManga(manga)) {
      throw new Error("This title is unavailable in the safe-rated catalogue.");
    }
    const attributes = manga.attributes;
    const relationships = Array.isArray(manga.relationships) ? manga.relationships : [];
    const authors = relationships.filter((r) => r.type === "author" || r.type === "artist")
      .map((r) => r.attributes && textOf(r.attributes.name)).filter(Boolean);
    const genres = Array.isArray(attributes.tags) ? attributes.tags.map((tag) => {
      const names = tag.attributes && tag.attributes.name ? tag.attributes.name : {};
      return textOf(names.en) || textOf(names[Object.keys(names)[0]]);
    }).filter(Boolean) : [];
    return {
      id: manga.id,
      title: firstTitle(attributes),
      href: SITE + "/title/" + manga.id,
      cover: coverURL(manga),
      description: descriptionOf(attributes),
      author: Array.from(new Set(authors)).join(", "),
      status: textOf(attributes.status),
      genres
    };
  }

  async function extractChapters(id) {
    const all = [];
    let offset = 0;
    let total = Infinity;
    let pageCount = 0;
    while (offset < total && pageCount < MAX_PAGES) {
      const payload = await getJSON("/manga/" + encodeURIComponent(id) + "/feed", {
        limit: CHAPTER_PAGE_SIZE,
        offset,
        "translatedLanguage[]": LANGUAGES,
        "order[volume]": "asc",
        "order[chapter]": "asc",
        "includes[]": ["scanlation_group"]
      });
      const data = Array.isArray(payload && payload.data) ? payload.data : [];
      total = Number.isFinite(Number(payload && payload.total)) ? Number(payload.total) : offset + data.length;
      for (const chapter of data) {
        const attrs = chapter.attributes || {};
        const relationships = Array.isArray(chapter.relationships) ? chapter.relationships : [];
        const groups = relationships.filter((r) => r.type === "scanlation_group");
        if (groups.some((group) => REMOVED_GROUP_IDS.includes(group.id))) continue;
        const groupNames = groups.map((group) => textOf(group.attributes && group.attributes.name)).filter(Boolean);
        const number = textOf(attrs.chapter);
        const volume = textOf(attrs.volume);
        const label = number ? "Chapter " + number : textOf(attrs.title) || "Oneshot";
        const title = (volume ? "Vol. " + volume + " · " : "") + label +
          (attrs.title && number ? " — " + textOf(attrs.title) : "") +
          (groupNames.length ? " · Scanlation: " + groupNames.join(", ") : " · Scanlation group not listed");
        all.push({
          id: chapter.id,
          title,
          href: SITE + "/chapter/" + chapter.id,
          number: number || undefined,
          language: textOf(attrs.translatedLanguage) || "en"
        });
      }
      if (!data.length) break;
      offset += data.length;
      pageCount += 1;
    }
    if (offset < total && pageCount >= MAX_PAGES) {
      throw new Error("Chapter list exceeds the module pagination safety limit.");
    }
    return all;
  }

  async function extractImages(chapterID) {
    const payload = await getJSON("/at-home/server/" + encodeURIComponent(chapterID));
    const chapter = payload && payload.chapter;
    const baseUrl = textOf(payload && payload.baseUrl);
    const hash = textOf(chapter && chapter.hash);
    const files = chapter && Array.isArray(chapter.data) ? chapter.data : [];
    if (!baseUrl || !hash || !files.length) throw new Error("MangaDex did not provide readable page images for this chapter.");
    return files.map((filename) => baseUrl.replace(/\/$/, "") + "/data/" + encodeURIComponent(hash) + "/" +
      String(filename).split("/").map(encodeURIComponent).join("/"));
  }

  globalThis.SynthetiqModule = {
    searchResults,
    extractDetails,
    extractChapters,
    extractImages
  };
})();
