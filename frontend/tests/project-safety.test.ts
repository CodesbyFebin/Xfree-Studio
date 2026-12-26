import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approveProject, isProjectApproved, resetApprovals, reviewProject, revokeApproval } from '../src/projectSafety';
import { generateProject, type StudioProject } from '../src/studio';

function withFile(project: StudioProject, path: string, content: string): StudioProject {
  return { ...project, files: [...project.files.filter((file) => file.path !== path), { path, content }] };
}

test('the local template starter passes review with no findings', () => {
  const review = reviewProject(generateProject('A tiny offline notes app'));
  assert.equal(review.allowed, true);
  assert.equal(review.requiresApproval, false);
  assert.deepEqual(review.findings, []);
  assert.equal(isProjectApproved(review), true);
});

test('a generated service worker needs explicit approval bound to the content', () => {
  resetApprovals();
  const base = generateProject('A tiny offline notes app');
  const project = withFile(base, 'service-worker.js', "self.addEventListener('fetch', () => {});");
  const review = reviewProject(project);
  assert.equal(review.allowed, true);
  assert.equal(review.requiresApproval, true);
  assert.ok(review.findings.some((finding) => finding.rule === 'service-worker-present'));
  assert.equal(isProjectApproved(review), false);

  approveProject(review);
  assert.equal(isProjectApproved(review), true);

  // Any edit changes the fingerprint and invalidates the approval.
  const edited = withFile(project, 'app.js', "console.log('changed');");
  const editedReview = reviewProject(edited);
  assert.notEqual(editedReview.fingerprint, review.fingerprint);
  assert.equal(isProjectApproved(editedReview), false);

  revokeApproval(review);
  assert.equal(isProjectApproved(review), false);
});

test('blocking patterns stop the export and cannot be approved', () => {
  resetApprovals();
  const base = generateProject('A tiny offline notes app');
  const cases: Array<[string, string]> = [
    ['app.js', 'eval("alert(1)")'],
    ['app.js', 'const f = new Function("return 1")();'],
    ['service-worker.js', "importScripts('https://evil.example/x.js');"],
  ];
  for (const [path, content] of cases) {
    const review = reviewProject(withFile(base, path, content));
    assert.equal(review.allowed, false, content);
    assert.equal(review.requiresApproval, false, content);
    approveProject(review);
    assert.equal(isProjectApproved(review), false, content);
  }
});

test('warnings flag network use and external resources without blocking', () => {
  const base = generateProject('A tiny offline notes app');
  const project = withFile(base, 'app.js', "fetch('https://api.example.com/data');");
  const review = reviewProject(project);
  assert.equal(review.allowed, true);
  assert.equal(review.requiresApproval, true);
  const rules = review.findings.map((finding) => finding.rule);
  assert.ok(rules.includes('network-request'));
  assert.ok(rules.includes('remote-url'));
});

test('documentation and JSON metadata are not scanned for code patterns', () => {
  const base = generateProject('A tiny offline notes app');
  const project = withFile(base, 'SPEC.md', 'Do not use eval( or new Function( in generated code.');
  const review = reviewProject(project);
  assert.equal(review.findings.length, 0);
  assert.equal(review.requiresApproval, false);
});
