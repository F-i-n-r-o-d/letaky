import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectBumpForCommit,
  detectHighestBump,
  incrementSemver,
} from './bump-version.mjs';

test('detectBumpForCommit rozpozná feat!, feat, fix a ignoruje chore(release)', () => {
  assert.equal(detectBumpForCommit('feat!: kompletní přepis API'), 'major');
  assert.equal(detectBumpForCommit('fix(auth)!: zrušení starého přihlášení'), 'major');
  assert.equal(
    detectBumpForCommit('feat: nový layout\n\nBREAKING CHANGE: jiný formát dat'),
    'major'
  );
  assert.equal(detectBumpForCommit('feat: sémantické verzování (#12)'), 'minor');
  assert.equal(detectBumpForCommit('feat(viewer): přiblížení dvojklikem'), 'minor');
  assert.equal(detectBumpForCommit('fix: oprava globus parseru'), 'patch');
  assert.equal(detectBumpForCommit('fix(ui): překlep v hlavičce'), 'patch');
  assert.equal(detectBumpForCommit('hotfix: rychlá oprava přihlášení'), 'patch');
  assert.equal(detectBumpForCommit('chore: úklid README'), 'none');
  assert.equal(detectBumpForCommit('chore(release): v0.2.0'), 'none');
});

test('detectHighestBump vybere nejvyšší prioritu z více commitů', () => {
  assert.equal(detectHighestBump(['chore: test', 'fix: bug', 'feat: novinka']), 'minor');
  assert.equal(detectHighestBump(['fix: bug', 'feat!: breaking']), 'major');
  assert.equal(detectHighestBump(['docs: popis', 'chore: lint']), 'none');
});

test('incrementSemver správně povyšuje major/minor/patch', () => {
  assert.equal(incrementSemver('0.1.0', 'patch'), '0.1.1');
  assert.equal(incrementSemver('0.1.4', 'minor'), '0.2.0');
  assert.equal(incrementSemver('0.2.5', 'major'), '1.0.0');
  assert.equal(incrementSemver('1.2.3', 'none'), '1.2.3');
});
