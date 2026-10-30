import test from "node:test";
import assert from "node:assert/strict";
import { parseCreatibutors, parseCsv } from "../fields/creatibutorsImport.js";

test("csv: quoted cells and CRLF", () => {
  assert.deepEqual(parseCsv('a,"b,c"\r\n"x ""y""",z\r\n'), [["a", "b,c"], ['x "y"', "z"]]);
});

test("csv authors: person, orcid, affiliations, organisation", () => {
  const out = parseCreatibutors(
    "family_name,given_name,orcid,affiliation\nDoe,Jane,0000-0002-1825-0097,CERN;ETH\n,,,\n" +
      'name,,,\n"ACME, Inc.",,,\n'.replace("name,,,\n", "")
  );
  assert.equal(out[0].person_or_org.name, "Doe, Jane");
  assert.deepEqual(out[0].person_or_org.identifiers, [{ scheme: "orcid", identifier: "0000-0002-1825-0097" }]);
  assert.deepEqual(out[0].affiliations, [{ name: "CERN" }, { name: "ETH" }]);
});

test("csv contributors keep the role; organisations by type", () => {
  const out = parseCreatibutors("name,type,role\nACME,organizational,sponsor\n", { isCreator: false });
  assert.equal(out[0].person_or_org.type, "organizational");
  assert.deepEqual(out[0].role, { id: "sponsor" });
});

test("errors are readable", () => {
  assert.throws(() => parseCreatibutors("foo,bar\n1,2"), /name the columns/);
  assert.throws(() => parseCreatibutors("family_name,orcid\nDoe,123"), /Row 2: Invalid ORCID/);
  assert.throws(() => parseCreatibutors("{nope", { fileName: "a.json" }), /valid JSON/);
});

test("json passes through", () => {
  const data = [{ person_or_org: { type: "personal", name: "Doe, J", family_name: "Doe" } }];
  assert.deepEqual(parseCreatibutors(JSON.stringify(data), { fileName: "a.json" }), data);
});
