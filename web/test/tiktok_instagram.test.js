"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const providers = require("../lib/providers");
const common = require("../lib/providers/common");
const tiktok = require("../lib/providers/tiktok");
const instagram = require("../lib/providers/instagram");

test("TikTok URL validation, type detection, and SSRF protection", () => {
  assert.equal(tiktok.validate("https://www.tiktok.com/@tiktok/video/123456").ok, true);
  assert.equal(tiktok.validate("https://vm.tiktok.com/ZM12345/").ok, true);
  assert.equal(tiktok.validate("http://www.tiktok.com/@tiktok").ok, false); // https only
  assert.equal(tiktok.validate("https://user:pass@www.tiktok.com/@tiktok").ok, false);
  assert.equal(tiktok.validate("https://evil.com/@tiktok").ok, false);

  assert.equal(tiktok.detectType("https://www.tiktok.com/@u/video/1"), "video");
  assert.equal(tiktok.detectType("https://www.tiktok.com/@u/photo/2"), "photo");
  assert.equal(tiktok.detectType("https://www.tiktok.com/@u/avatar"), "avatar");
  assert.equal(tiktok.detectType("https://www.tiktok.com/@u/reposts"), "reposts");
  assert.equal(tiktok.detectType("https://www.tiktok.com/@u"), "profile");
  assert.equal(providers.resolveProvider("https://vt.tiktok.com/abc/").id, "tiktok");
});

test("TikTok parsers handle yt-dlp profile JSON and gallery-dl avatar/reposts JSON", () => {
  const ytFixture = JSON.stringify({
    title: "tiktok",
    channel: "TikTok",
    entries: [
      {
        id: "7724477482014887199",
        title: "First clip",
        uploader: "tiktok",
        duration: 15,
        formats: [{ format_id: "h264_540p", format_note: "no watermark" }],
      },
      {
        id: "7724477482014887200",
        title: "Second clip",
        uploader: "tiktok",
        duration: 30,
        formats: [{ format_id: "download_addr", format_note: "watermarked" }],
      },
    ],
  });
  const parsedYt = tiktok.parseTikTokYtDlpJson(ytFixture, "https://www.tiktok.com/@tiktok");
  assert.equal(parsedYt.isPlaylist, true);
  assert.equal(parsedYt.entries.length, 2);
  assert.equal(parsedYt.profile.isPrivate, null);
  assert.equal(parsedYt.entries[0].watermarkWarning, false);
  assert.equal(parsedYt.entries[1].watermarkWarning, true);

  const gdlAvatarFixture = JSON.stringify([
    [
      2,
      {
        uniqueId: "tiktok",
        nickname: "TikTok",
        privateAccount: false,
        avatarLarger: "https://p16.tiktokcdn.com/avatar_1080.jpeg",
      },
    ],
  ]);
  const parsedAvatar = tiktok.parseTikTokGalleryDlEntries(
    gdlAvatarFixture,
    "https://www.tiktok.com/@tiktok/avatar",
    "avatar"
  );
  assert.equal(parsedAvatar.privacy.isPrivate, false);
  assert.equal(parsedAvatar.entries.length, 1);
  assert.equal(parsedAvatar.entries[0].directUrl, "https://p16.tiktokcdn.com/avatar_1080.jpeg");

  const gdlPrivateFixture = JSON.stringify([
    [2, { uniqueId: "priv", privateAccount: true, avatarLarger: "https://x.com/a.jpg" }],
  ]);
  const parsedPriv = tiktok.parseTikTokGalleryDlEntries(gdlPrivateFixture, "https://www.tiktok.com/@priv/reposts", "reposts");
  assert.equal(parsedPriv.privacy.isPrivate, true);
});

test("TikTok public-account gate allows only an explicitly open account", () => {
  assert.doesNotThrow(() => tiktok.assertTikTokPublic({ known: true, isPrivate: false }));
  assert.throws(() => tiktok.assertTikTokPublic({ known: true, isPrivate: true }), /hesab gizlidir/i);
  assert.throws(() => tiktok.assertTikTokPublic({ known: false, isPrivate: null }), /statusu müəyyən edilə bilmədi/i);
});

test("TikTok profile sections allow known private accounts only with browser cookies", async () => {
  const originalSpawnCollect = common.spawnCollect;
  const calls = [];
  const privateProfile = JSON.stringify([[
    2,
    {
      uniqueId: "private",
      privateAccount: true,
      avatarLarger: "https://cdn.example/avatar.jpg",
    },
  ]]);
  const privateRepost = JSON.stringify([[
    2,
    {
      uniqueId: "private",
      privateAccount: true,
      id: "repost-1",
      author: { uniqueId: "creator", nickname: "Creator" },
      desc: "Reposted clip",
      video: { duration: 5, cover: "https://cdn.example/cover.jpg" },
    },
  ]]);
  try {
    common.spawnCollect = async (_bin, args) => {
      calls.push(args);
      if (args.includes("--simulate")) {
        return {
          code: 0,
          stdout: args.at(-1).endsWith("/reposts") ? privateRepost : privateProfile,
          stderr: "",
        };
      }
      return {
        code: 0,
        stdout: JSON.stringify({ entries: [{ id: "post-1", title: "Private post", uploader: "private" }] }),
        stderr: "",
      };
    };

    const cookieOptions = { cookiesFromBrowser: "chrome" };
    const avatar = await tiktok.list("https://www.tiktok.com/@private/avatar", cookieOptions);
    assert.equal(avatar.entries.length, 1);
    assert.equal(avatar.profile.isPrivate, true);

    const reposts = await tiktok.list("https://www.tiktok.com/@private/reposts", cookieOptions);
    assert.equal(reposts.entries.length, 1);
    assert.equal(reposts.entries[0].title, "Reposted clip");

    const posts = await tiktok.list("https://www.tiktok.com/@private", { ...cookieOptions, section: "posts" });
    assert.equal(posts.profile.isPrivate, true);
    assert.equal(posts.entries[0].title, "Private post");
    assert.ok(calls.every((args) => args.includes("--cookies-from-browser") && args.includes("chrome")));

    for (const options of [{}, cookieOptions]) {
      calls.length = 0;
      common.spawnCollect = async (_bin, args) => {
        calls.push(args);
        return {
          code: 0,
          stdout: JSON.stringify([[
            2,
            { uniqueId: "private", avatarLarger: "https://cdn.example/avatar.jpg" },
          ]]),
          stderr: "",
        };
      };
      await assert.rejects(
        () => tiktok.list("https://www.tiktok.com/@private/avatar", options),
        /statusu müəyyən edilə bilmədi/i
      );
      assert.equal(calls.length, 1);
    }

    common.spawnCollect = async (_bin, args) => {
      calls.push(args);
      return { code: 0, stdout: privateProfile, stderr: "" };
    };
    await assert.rejects(
      () => tiktok.list("https://www.tiktok.com/@private/avatar"),
      /hesab gizlidir/i
    );
  } finally {
    common.spawnCollect = originalSpawnCollect;
  }
});

test("TikTok Highlights selection fails clearly without making a provider request", async () => {
  const originalSpawnCollect = common.spawnCollect;
  let calls = 0;
  common.spawnCollect = async () => {
    calls += 1;
    return { code: 0, stdout: "[]", stderr: "" };
  };
  try {
    await assert.rejects(
      () => tiktok.list("https://www.tiktok.com/@private", { section: "highlights" }),
      /TikTok-da Instagram Highlights bölməsi yoxdur/i
    );
    assert.equal(calls, 0);
  } finally {
    common.spawnCollect = originalSpawnCollect;
  }
});

test("TikTok profile listing requires explicit public status before yt-dlp runs", async () => {
  const originalSpawnCollect = common.spawnCollect;
  const profileUrl = "https://www.tiktok.com/@example";
  const profileResponse = (privacy) => JSON.stringify([[
    2,
    {
      uniqueId: "example",
      privateAccount: privacy,
      avatarLarger: "https://cdn.example/avatar.jpg",
    },
  ]]);
  const playlistResponse = JSON.stringify({
    entries: [{ id: "1", title: "Public clip", uploader: "example" }],
  });
  try {
    let calls = 0;
    common.spawnCollect = async () => {
      calls += 1;
      return { code: 0, stdout: calls === 1 ? profileResponse(false) : playlistResponse, stderr: "" };
    };
    const listed = await tiktok.list(profileUrl);
    assert.equal(listed.profile.isPrivate, false);
    assert.equal(listed.entries.length, 1);
    assert.equal(calls, 2);

    for (const [status, response] of [
      ["private", profileResponse(true)],
      ["unknown", JSON.stringify([[2, { uniqueId: "example", avatarLarger: "https://cdn.example/avatar.jpg" }]])],
    ]) {
      calls = 0;
      common.spawnCollect = async () => {
        calls += 1;
        return { code: 0, stdout: response, stderr: "" };
      };
      await assert.rejects(() => tiktok.list(profileUrl), status === "private" ? /hesab gizlidir/i : /statusu müəyyən edilə bilmədi/i);
      assert.equal(calls, 1);
    }
  } finally {
    common.spawnCollect = originalSpawnCollect;
  }
});

test("Instagram URL validation, type detection, and public-only privacy checks", () => {
  assert.equal(instagram.validate("https://www.instagram.com/reel/C_123/").ok, true);
  assert.equal(instagram.validate("http://www.instagram.com/reel/C_123/").ok, false);
  assert.equal(instagram.validate("https://user:pass@instagram.com/p/123/").ok, false);

  assert.equal(instagram.detectType("https://www.instagram.com/reel/ABC/"), "reel");
  assert.equal(instagram.detectType("https://www.instagram.com/p/ABC/"), "post");
  assert.equal(instagram.detectType("https://www.instagram.com/natgeo/highlights/"), "highlights");
  assert.equal(instagram.detectType("https://www.instagram.com/natgeo/reposts/"), "reposts");
  assert.equal(instagram.detectType("https://www.instagram.com/natgeo/avatar/"), "avatar");
  assert.equal(instagram.detectType("https://www.instagram.com/natgeo/"), "profile");

  assert.deepEqual(instagram.checkInstagramPrivacy({ is_private: true }), { known: true, isPrivate: true });
  assert.deepEqual(instagram.checkInstagramPrivacy({ is_private: false }), { known: true, isPrivate: false });
  assert.deepEqual(instagram.checkInstagramPrivacy({ username: "unknown" }), { known: false, isPrivate: null });
  assert.doesNotThrow(() => instagram.assertInstagramPublic({ known: true, isPrivate: false }));
  assert.throws(() => instagram.assertInstagramPublic({ known: true, isPrivate: true }), /hesab gizlidir/i);
  assert.throws(() => instagram.assertInstagramPublic({ known: false, isPrivate: null }), /statusu müəyyən edilə bilmədi/i);
  assert.doesNotThrow(() => instagram.assertInstagramAuthenticatedAccess({ known: true, isPrivate: false }, { cookiesFromBrowser: "chrome" }));
  assert.doesNotThrow(() => instagram.assertInstagramAuthenticatedAccess({ known: true, isPrivate: true }, { cookiesFromBrowser: "chrome" }));
  assert.throws(() => instagram.assertInstagramAuthenticatedAccess({ known: true, isPrivate: true }, {}), /cookie.*təsdiqlənməlidir/i);
  assert.throws(() => instagram.assertInstagramAuthenticatedAccess({ known: false, isPrivate: null }, { cookiesFromBrowser: "chrome" }), /statusu müəyyən edilə bilmədi/i);
});

test("Instagram single-post privacy metadata must explicitly identify an open account", () => {
  const open = instagram.parseInstagramGalleryDlEntries(
    JSON.stringify([[2, { user: { username: "public", is_private: false }, shortcode: "A1" }]]),
    "https://www.instagram.com/p/A1/",
    "post"
  );
  const unknown = instagram.parseInstagramGalleryDlEntries(
    JSON.stringify([[2, { shortcode: "A1" }]]),
    "https://www.instagram.com/p/A1/",
    "post"
  );
  assert.doesNotThrow(() => instagram.assertInstagramPublic(open.privacy));
  assert.throws(() => instagram.assertInstagramPublic(unknown.privacy), /statusu müəyyən edilə bilmədi/i);
});

test("Instagram single-post listing rejects private and unknown account status", async () => {
  const originalSpawnCollect = common.spawnCollect;
  const url = "https://www.instagram.com/p/ABC/";
  try {
    common.spawnCollect = async () => ({
      code: 0,
      stdout: JSON.stringify([[2, { user: { username: "public", is_private: false }, shortcode: "ABC" }]]),
      stderr: "",
    });
    const listed = await instagram.list(url);
    assert.equal(listed.entries.length, 1);

    for (const [status, payload] of [
      ["private", { user: { username: "private", is_private: true }, shortcode: "ABC" }],
      ["unknown", { shortcode: "ABC" }],
    ]) {
      common.spawnCollect = async () => ({ code: 0, stdout: JSON.stringify([[2, payload]]), stderr: "" });
      await assert.rejects(
        () => instagram.list(url),
        status === "private" ? /hesab gizlidir/i : /statusu müəyyən edilə bilmədi/i
      );
    }

    let downloadArgs = [];
    common.spawnCollect = async (_bin, args) => {
      downloadArgs = args;
      return {
        code: 0,
        stdout: JSON.stringify([[
          2,
          { user: { username: "private", is_private: true }, shortcode: "ABC" },
        ]]),
        stderr: "",
      };
    };
    const privatePost = await instagram.list(url, { cookiesFromBrowser: "chrome" });
    assert.equal(privatePost.entries.length, 1);
    assert.ok(downloadArgs.includes("--cookies-from-browser"));
    assert.ok(downloadArgs.includes("chrome"));
  } finally {
    common.spawnCollect = originalSpawnCollect;
  }
});

test("Instagram profile sections list private profiles only with the selected browser session", async () => {
  const originalSpawnCollect = common.spawnCollect;
  const calls = [];
  const privateInfo = JSON.stringify([[
    2,
    {
      user: {
        username: "private",
        is_private: true,
        profile_pic_url_hd: "https://cdn.example/instagram-avatar.jpg",
      },
    },
  ]]);
  try {
    common.spawnCollect = async (_bin, args) => {
      calls.push(args);
      const url = args.at(-1);
      if (url.endsWith("/info/")) {
        return { code: 0, stdout: privateInfo, stderr: "" };
      }
      if (url.endsWith("/highlights/")) {
        return {
          code: 0,
          stdout: JSON.stringify([[
            2,
            {
              user: { username: "private", is_private: true },
              highlight_id: "highlight-1",
              title: "Private highlight",
            },
          ]]),
          stderr: "",
        };
      }
      if (url.endsWith("/reposts/")) {
        return {
          code: 0,
          stdout: JSON.stringify([[
            2,
            {
              user: { username: "private", is_private: true },
              shortcode: "repost-1",
              caption: "Private repost",
            },
          ]]),
          stderr: "",
        };
      }
      return {
        code: 0,
        stdout: JSON.stringify([[
          2,
          {
            user: { username: "private", is_private: true },
            shortcode: "post-1",
            caption: "Private post",
          },
        ]]),
        stderr: "",
      };
    };

    const cookieOptions = { cookiesFromBrowser: "chrome" };
    const avatar = await instagram.list("https://www.instagram.com/private/avatar/", cookieOptions);
    assert.equal(avatar.entries.length, 1);
    assert.equal(avatar.profile.isPrivate, true);

    for (const [section, title] of [
      ["posts", "Private post"],
      ["highlights", "Private highlight"],
      ["reposts", "Private repost"],
    ]) {
      const listed = await instagram.list(`https://www.instagram.com/private/${section}/`, {
        ...cookieOptions,
        section,
      });
      assert.equal(listed.profile.isPrivate, true);
      assert.equal(listed.entries[0].title, title);
    }
    assert.ok(calls.every((args) => args.includes("--cookies-from-browser") && args.includes("chrome")));

    calls.length = 0;
    await assert.rejects(
      () => instagram.list("https://www.instagram.com/private/avatar/"),
      /cookie.*giriş təsdiqlənməlidir/i
    );
    assert.equal(calls.length, 1);

    common.spawnCollect = async (_bin, args) => ({
      code: 0,
      stdout: JSON.stringify([[2, { user: { username: "private" } }]]),
      stderr: "",
    });
    await assert.rejects(
      () => instagram.list("https://www.instagram.com/private/avatar/", cookieOptions),
      /statusu müəyyən edilə bilmədi/i
    );
  } finally {
    common.spawnCollect = originalSpawnCollect;
  }
});

test("Instagram gallery-dl parser extracts highlights, reposts, and avatar", () => {
  const hlFixture = JSON.stringify([
    [
      2,
      {
        user: { username: "natgeo", full_name: "National Geographic", is_private: false, profile_pic_url_hd: "https://ig.cdn/dp.jpg" },
        highlight_id: "179123456",
        title: "Travel 2026",
        cover_url: "https://ig.cdn/cover1.jpg",
      },
    ],
  ]);
  const parsedHl = instagram.parseInstagramGalleryDlEntries(hlFixture, "https://www.instagram.com/natgeo/highlights/", "highlights");
  assert.equal(parsedHl.privacy.isPrivate, false);
  assert.equal(parsedHl.entries.length, 1);
  assert.equal(parsedHl.entries[0].title, "Travel 2026");
  assert.equal(parsedHl.entries[0].url, "https://www.instagram.com/stories/highlights/179123456/");

  const repostFixture = JSON.stringify([
    [
      2,
      {
        user: { username: "natgeo", is_private: false },
        shortcode: "XYZ999",
        caption: "Reposted video",
        is_video: true,
        display_url: "https://ig.cdn/thumb.jpg",
      },
    ],
  ]);
  const parsedRep = instagram.parseInstagramGalleryDlEntries(repostFixture, "https://www.instagram.com/natgeo/reposts/", "reposts");
  assert.equal(parsedRep.entries.length, 1);
  assert.equal(parsedRep.entries[0].url, "https://www.instagram.com/p/XYZ999/");
  assert.equal(parsedRep.entries[0].mediaType, "video");
});

test("Instagram buildDownload adds sleep-request and builds yt-dlp / gallery-dl args", () => {
  const reelSpec = instagram.buildDownload(
    { url: "https://www.instagram.com/reel/ABC/", title: "My Reel", mediaType: "video" },
    { format: "mp3", audioBitrate: "320", outputDir: "/tmp/ig" }
  );
  assert.equal(reelSpec.tool, "yt-dlp");
  assert.ok(reelSpec.args.includes("320K"));
  assert.ok(reelSpec.args.includes("--sleep-requests"));

  const hlSpec = instagram.buildDownload(
    { url: "https://www.instagram.com/stories/highlights/123/", mediaType: "highlight" },
    { outputDir: "/tmp/ig" }
  );
  assert.equal(hlSpec.tool, "gallery-dl");
  assert.ok(hlSpec.args.includes("--sleep-request"));
});
