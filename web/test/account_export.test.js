"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { MAX_FILE_BYTES, MAX_PROFILE_SELECTION, parseDocuments, parseFiles, toCsv, toJson, buildProfileTargets } = require("../public/account-export");

test("parses Instagram followers and following JSON from an official export", () => {
  const entries = parseDocuments([
    {
      name: "followers_1.json",
      data: [
        {
          title: "",
          string_list_data: [
            { href: "https://www.instagram.com/alice/?access_token=secret#fragment", value: "alice", timestamp: 1700000000 },
          ],
        },
      ],
    },
    {
      name: "following.json",
      data: {
        relationships_following: [
          {
            title: "bob",
            string_list_data: [
              { href: "https://www.instagram.com/bob/", value: "bob", timestamp: 1700000100 },
            ],
          },
        ],
      },
    },
  ], "instagram");

  assert.deepEqual(entries.map(({ username, relation }) => ({ username, relation })), [
    { username: "alice", relation: "followers" },
    { username: "bob", relation: "following" },
  ]);
  assert.equal(entries[0].profileUrl, "https://www.instagram.com/alice/");
  assert.equal(entries[0].timestamp, "1700000000");
});

test("parses nested TikTok follower/following lists and ignores unrelated profile details", () => {
  const entries = parseDocuments([{
    name: "user_data.json",
    data: {
      Profile: {
        "Follower List": {
          "Follower List": [{ UserName: "alice", Date: "2026-03-01 10:00:00" }],
        },
        "Following List": [{ UserName: "bob", Date: "2026-03-02 10:00:00" }],
      },
      "Profile Information": { Username: "owner", Bio: "not an account row" },
    },
  }], "tiktok");

  assert.deepEqual(entries.map(({ username, relation }) => ({ username, relation })), [
    { username: "alice", relation: "followers" },
    { username: "bob", relation: "following" },
  ]);
  assert.equal(entries[0].profileUrl, "https://www.tiktok.com/@alice");
  assert.equal(entries.some((entry) => entry.username === "owner"), false);
});

test("deduplicates case-insensitive accounts and rejects invalid platform or unknown JSON", () => {
  const entries = parseDocuments([{
    name: "followers.json",
    data: { followers: ["Alice", "alice", "Bob"] },
  }], "instagram");
  assert.equal(entries.length, 2);
  assert.throws(() => parseDocuments([{ name: "data.json", data: { unrelated: [] } }], "instagram"), /siyahısı tanınmadı/i);
  assert.throws(() => parseDocuments([{ name: "followers.json", data: [] }], "facebook"), /platformasını seçin/i);
});

test("reads only JSON files within bounded size and reports malformed JSON", async () => {
  const file = (name, value) => ({
    name,
    size: Buffer.byteLength(value),
    text: async () => value,
  });
  const entries = await parseFiles([
    file("followers.json", JSON.stringify({ followers: ["alice"] })),
  ], "instagram");
  assert.equal(entries.length, 1);
  await assert.rejects(parseFiles([file("followers.zip", "{}")], "instagram"), /yalnız.*json/i);
  await assert.rejects(parseFiles([file("followers.json", "{")], "instagram"), /json oxunmadı/i);
  const oversized = { ...file("followers.json", "{}"), size: MAX_FILE_BYTES + 1 };
  await assert.rejects(parseFiles([oversized], "instagram"), /50 MB limitini keçir/i);
});

test("exports selected entries as formula-safe CSV or minimal JSON", () => {
  const entry = {
    platform: "instagram",
    relation: "followers",
    username: "=1+1",
    profileUrl: "https://www.instagram.com/=1%2B1/",
    timestamp: "1700000000",
    internalKey: "must-not-export",
  };
  const csv = toCsv([entry]);
  assert.match(csv, /"'=1\+1"/);
  assert.doesNotMatch(csv, /must-not-export/);

  const json = JSON.parse(toJson([entry]));
  assert.deepEqual(json, [{
    platform: "instagram",
    relation: "followers",
    username: "=1+1",
    profileUrl: "https://www.instagram.com/=1%2B1/",
    timestamp: "1700000000",
  }]);
});

test("builds bounded Instagram and TikTok profile targets for selected export entries", () => {
  const targets = buildProfileTargets([
    { platform: "instagram", username: "alice", relation: "followers" },
    { platform: "tiktok", username: "bob", relation: "following" },
  ], "posts");
  assert.deepEqual(targets, [
    { platform: "instagram", username: "alice", url: "https://www.instagram.com/alice/", section: "posts" },
    { platform: "tiktok", username: "bob", url: "https://www.tiktok.com/@bob", section: "posts" },
  ]);
  assert.throws(() => buildProfileTargets([], "posts"), /ən azı bir hesab/i);
  assert.throws(() => buildProfileTargets([{ platform: "instagram", username: "alice" }], "bad"), /bölməsini seçin/i);
  assert.equal(MAX_PROFILE_SELECTION, 20);
});
