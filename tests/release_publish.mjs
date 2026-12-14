import assert from 'node:assert/strict';
import {
    planReleaseUpload,
    verifyReleaseAssets,
} from '../scripts/release-lib.mjs';

assert.equal(planReleaseUpload({ draft: true, assets: [] }), 'fill-draft');
assert.equal(planReleaseUpload({ draft: false, assets: [] }), 'adopt-empty');
assert.equal(planReleaseUpload({ draft: false, assets: [{ name: 'a.exe' }] }), 'fail');
assert.equal(planReleaseUpload({ draft: false, assets: [{ name: 'a.exe' }] }, { force: true }), 'replace');
assert.equal(planReleaseUpload({ draft: false, assets: [{ name: 'a.exe' }] }, { force: false }), 'fail');

assert.deepEqual(verifyReleaseAssets(
    [{ name: 'a.exe', size: 10 }],
    [{ name: 'a.exe', size: 10, state: 'uploaded' }],
), []);

const problems = verifyReleaseAssets(
    [{ name: 'a.exe', size: 10 }, { name: 'b.zip', size: 20 }],
    [{ name: 'a.exe', size: 9, state: 'uploaded' }, { name: 'b.zip', size: 20, state: 'starter' }],
);
assert.equal(problems.length, 2);
assert.match(problems[0], /size 9 != 10/);
assert.match(problems[1], /state=starter/);

const missing = verifyReleaseAssets([{ name: 'a.exe', size: 10 }], []);
assert.deepEqual(missing, ['missing a.exe']);

console.log('OK release publish helpers');
