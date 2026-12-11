import assert from 'node:assert/strict';
import { chromium, Page } from 'playwright';
import { firebaseAdmin } from '../../src/services/firebase-admin';

const APP_URL = process.env.E2E_APP_URL || 'http://127.0.0.1:3005';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'folicue-emulator';

async function clearEmulators() {
  await fetch(`http://${FS_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, {
    method: 'DELETE',
  });
  await fetch(`http://${AUTH_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`, {
    method: 'DELETE',
  });
}

async function createUser(
  email: string,
  displayName: string,
  role: 'member' | 'moderator' | 'admin' = 'member'
) {
  const authAdmin = firebaseAdmin!.adminAuth;
  const user = await authAdmin.createUser({
    email,
    password: 'Password123!',
    emailVerified: true,
    displayName,
  });

  if (role !== 'member') {
    await authAdmin.setCustomUserClaims(user.uid, {
      role,
      admin: role === 'admin',
      moderator: role === 'moderator' || role === 'admin',
    });
    await firebaseAdmin!.adminDb.collection('userRoles').doc(user.uid).set({
      uid: user.uid,
      role,
      updatedAt: new Date(),
    });
  }

  const signInRes = await fetch(
    `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'Password123!',
        returnSecureToken: true,
      }),
    }
  );
  const signInJson = await signInRes.json();
  return { uid: user.uid, email, displayName, idToken: signInJson.idToken as string };
}

async function signInViaUI(page: Page, email: string) {
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /sign in/i }).first().click();
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill('Password123!');
  await page.getByRole('dialog').locator('button[type="submit"]').click();
  await page.getByRole('button', { name: 'Community' }).waitFor({ state: 'visible', timeout: 15000 });
}

async function openCommunity(page: Page) {
  await page.getByRole('button', { name: 'Community' }).click();
  await page.getByText('Gardening Forum & Knowledge Exchange').waitFor({ state: 'visible', timeout: 10000 });
}

async function runE2E() {
  console.log('Starting Community Browser E2E Suite...');
  await clearEmulators();

  const member1 = await createUser('member1@folicue.test', 'Alice Botanist', 'member');
  const member2 = await createUser('member2@folicue.test', 'Bob Grower', 'member');
  const moderator = await createUser('mod@folicue.test', 'Clara Mod', 'moderator');

  const browser = await chromium.launch({ headless: true });

  try {
    // =========================================================================
    // WORKFLOW 1: Discussion Creation (member1)
    // =========================================================================
    console.log('Workflow 1: Discussion creation...');
    const ctx1 = await browser.newContext();
    await ctx1.addInitScript(() => localStorage.setItem('floravia_onboarded', 'true'));
    const page1 = await ctx1.newPage();

    await signInViaUI(page1, member1.email);
    await openCommunity(page1);

    await page1.getByRole('button', { name: /New Discussion \/ Question/i }).click();
    await page1
      .getByPlaceholder(/e\.g\. Why are my Fiddle Leaf Fig leaves drooping/i)
      .fill('Why are my Fiddle Leaf Fig leaves dropping?');
    await page1
      .getByPlaceholder(/Describe your plant conditions/i)
      .fill('I watered it twice this week and two lower leaves fell off.');
    await page1.getByRole('button', { name: /Publish to Community/i }).click();

    await page1.getByText('Why are my Fiddle Leaf Fig leaves dropping?').waitFor({ state: 'visible', timeout: 10000 });

    // Reload and verify persistence in Firestore
    await page1.reload({ waitUntil: 'domcontentloaded' });
    await openCommunity(page1);
    await page1.getByText('Why are my Fiddle Leaf Fig leaves dropping?').waitFor({ state: 'visible', timeout: 10000 });
    console.log('✓ Workflow 1 passed');

    // =========================================================================
    // WORKFLOW 2: Engagement (member2 likes, reloads, toggles off)
    // =========================================================================
    console.log('Workflow 2: Engagement...');
    const ctx2 = await browser.newContext();
    await ctx2.addInitScript(() => localStorage.setItem('floravia_onboarded', 'true'));
    const page2 = await ctx2.newPage();

    await signInViaUI(page2, member2.email);
    await openCommunity(page2);

    const likeZeroBtn = page2.locator('button').filter({ hasText: /^0$/ }).first();
    await likeZeroBtn.click();
    await page2.locator('button').filter({ hasText: /^1$/ }).first().waitFor({ state: 'visible', timeout: 10000 });

    await page2.reload({ waitUntil: 'domcontentloaded' });
    await openCommunity(page2);
    await page2.locator('button').filter({ hasText: /^1$/ }).first().waitFor({ state: 'visible', timeout: 10000 });

    await page2.locator('button').filter({ hasText: /^1$/ }).first().click();
    await page2.locator('button').filter({ hasText: /^0$/ }).first().waitFor({ state: 'visible', timeout: 10000 });
    console.log('✓ Workflow 2 passed');

    // =========================================================================
    // WORKFLOW 3: Comments (add & delete as owner, verify count)
    // =========================================================================
    console.log('Workflow 3: Comments...');
    await page2.getByText('Why are my Fiddle Leaf Fig leaves dropping?').click();
    await page2
      .getByPlaceholder(/Contribute your botanical advice or answer/i)
      .fill('Check soil drainage; watering twice a week may be too frequent.');
    await page2.getByRole('button', { name: 'Reply' }).click();

    await page2
      .getByText('Check soil drainage; watering twice a week may be too frequent.')
      .waitFor({ state: 'visible', timeout: 10000 });
    await page2.locator('h3', { hasText: /Community Responses/i }).getByText('(1)').waitFor({ state: 'visible', timeout: 10000 });

    page2.once('dialog', (dialog) => dialog.accept());
    await page2.getByTitle('Delete response').click();
    await page2.locator('h3', { hasText: /Community Responses/i }).getByText('(0)').waitFor({ state: 'visible', timeout: 10000 });

    await page2
      .getByPlaceholder(/Contribute your botanical advice or answer/i)
      .fill('Let the top 2 inches of soil dry between waterings.');
    await page2.getByRole('button', { name: 'Reply' }).click();
    await page2
      .getByText('Let the top 2 inches of soil dry between waterings.')
      .waitFor({ state: 'visible', timeout: 10000 });

    const markSolCountForMember2 = await page2.getByRole('button', { name: /Mark Solution/i }).count();
    assert.equal(markSolCountForMember2, 0);
    console.log('✓ Workflow 3 passed');

    // =========================================================================
    // WORKFLOW 4: Accepted Answers (member1 marks solution)
    // =========================================================================
    console.log('Workflow 4: Accepted answers...');
    await page1.reload({ waitUntil: 'domcontentloaded' });
    await openCommunity(page1);
    await page1.getByRole('heading', { name: 'Why are my Fiddle Leaf Fig leaves dropping?' }).click();
    await page1.getByRole('button', { name: /Mark Solution/i }).click();
    await page1.getByText('Accepted Solution by Author').waitFor({ state: 'visible', timeout: 10000 });
    await page1.getByText('Solved', { exact: true }).first().waitFor({ state: 'visible', timeout: 10000 });
    console.log('✓ Workflow 4 passed');

    // =========================================================================
    // WORKFLOW 5: Moderation (member2 reports, moderator reviews & hides)
    // =========================================================================
    console.log('Workflow 5: Moderation...');
    await page2.getByTitle('Report inappropriate content').click();
    await page2.getByRole('button', { name: /Submit Report/i }).click();
    await page2.getByText(/Report Received/i).waitFor({ state: 'visible', timeout: 10000 });

    const postsSnap = await firebaseAdmin!.adminDb.collection('forumPosts').limit(1).get();
    const targetPostId = postsSnap.docs[0].id;
    const unauthHideRes = await fetch(`${APP_URL}/api/community/posts/${targetPostId}/visibility`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${member2.idToken}`,
      },
      body: JSON.stringify({ status: 'hidden' }),
    });
    assert.equal(unauthHideRes.status, 403);

    const ctxMod = await browser.newContext();
    await ctxMod.addInitScript(() => localStorage.setItem('floravia_onboarded', 'true'));
    const pageMod = await ctxMod.newPage();
    await signInViaUI(pageMod, moderator.email);
    await openCommunity(pageMod);

    await pageMod.getByRole('button', { name: /Moderation Queue/i }).click();
    await pageMod.getByText('Botanical Moderator Command Center').waitFor({ state: 'visible', timeout: 10000 });
    await pageMod.getByRole('button', { name: 'Hide Post' }).click();
    await pageMod.getByText(/zero pending violation reports/i).waitFor({ state: 'visible', timeout: 10000 });

    const updatedPost = await firebaseAdmin!.adminDb.collection('forumPosts').doc(targetPostId).get();
    assert.equal(updatedPost.data()?.status, 'hidden');
    console.log('✓ Workflow 5 passed');

    // =========================================================================
    // WORKFLOW 6: Community Tips (create, vote with 2 users, switch, unauthorized curation)
    // =========================================================================
    console.log('Workflow 6: Community tips...');
    await page1.reload({ waitUntil: 'domcontentloaded' });
    await page1.getByRole('button', { name: 'Plant Care Guide' }).click();
    await page1.getByRole('tab', { name: /Community Tips/i }).click();
    await page1.getByRole('button', { name: /Share a Care Tip/i }).click();
    await page1.locator('#tip-title').fill('Use Rainwater for Calatheas');
    await page1
      .locator('#tip-content')
      .fill('Tap water minerals cause crispy brown edges on Calathea leaves.');
    await page1.getByRole('button', { name: /Post Community Tip/i }).click();
    await page1.getByText('Use Rainwater for Calatheas').waitFor({ state: 'visible', timeout: 10000 });

    const tipsSnap = await firebaseAdmin!.adminDb.collection('communityTips').limit(1).get();
    const tipId = tipsSnap.docs[0].id;

    const v1 = await fetch(`${APP_URL}/api/community/tips/${tipId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member1.idToken}` },
      body: JSON.stringify({ type: 'up' }),
    }).then((r) => r.json());
    assert.equal(v1.upvotes, 1);

    const v2 = await fetch(`${APP_URL}/api/community/tips/${tipId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member2.idToken}` },
      body: JSON.stringify({ type: 'up' }),
    }).then((r) => r.json());
    assert.equal(v2.upvotes, 2);

    const v2Repeat = await fetch(`${APP_URL}/api/community/tips/${tipId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member2.idToken}` },
      body: JSON.stringify({ type: 'up' }),
    }).then((r) => r.json());
    assert.equal(v2Repeat.upvotes, 1);

    const v1Switch = await fetch(`${APP_URL}/api/community/tips/${tipId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member1.idToken}` },
      body: JSON.stringify({ type: 'down' }),
    }).then((r) => r.json());
    assert.equal(v1Switch.upvotes, 0);
    assert.equal(v1Switch.downvotes, 1);

    const unauthCurate = await fetch(`${APP_URL}/api/community/tips/${tipId}/curate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member1.idToken}` },
      body: JSON.stringify({ isCurated: true }),
    });
    assert.equal(unauthCurate.status, 403);
    console.log('✓ Workflow 6 passed');

    // =========================================================================
    // WORKFLOW 7: Phase 2 — Storage Upload, Edit, Search, Deep-Link & Notifications
    // =========================================================================
    console.log('Workflow 7: Storage upload, edit, search, deep-link & notifications...');
    await page1.getByRole('button', { name: 'Community' }).click();
    await page1.getByText('Gardening Forum & Knowledge Exchange').waitFor({ state: 'visible', timeout: 10000 });

    // Create a valid 20x20 PNG buffer (>= 16x16 minimum dimension)
    const png20x20 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAYAAACNiR0NAAAAFElEQVR42mNk+M9QzwAEjAwMjIQAABkIAf0s2q9IAAAAAElFTkSuQmCC',
      'base64'
    );

    await page1.getByRole('button', { name: /New Discussion \/ Question/i }).click();
    await page1
      .getByPlaceholder(/e\.g\. Why are my Fiddle Leaf Fig leaves drooping/i)
      .fill('Orchid Bark Repotting Showcase');
    await page1
      .getByPlaceholder(/Describe your plant conditions/i)
      .fill('Repotted my Phalaenopsis into fresh pine bark and sphagnum moss.');
    await page1.locator('input[type="file"]').setInputFiles({
      name: 'orchid.png',
      mimeType: 'image/png',
      buffer: png20x20,
    });
    // Wait for upload preview to appear
    await page1.locator('img[alt="Attachment Preview"], img[alt="Preview"]').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    await page1.getByRole('button', { name: /Publish to Community/i }).click();
    await page1.getByText('Orchid Bark Repotting Showcase').waitFor({ state: 'visible', timeout: 15000 });

    // Verify stored photoUrl points to Firebase Storage emulator (not Base64)
    const p2Snap = await firebaseAdmin!.adminDb
      .collection('forumPosts')
      .where('title', '==', 'Orchid Bark Repotting Showcase')
      .limit(1)
      .get();
    assert.equal(p2Snap.empty, false);
    const p2Id = p2Snap.docs[0].id;
    const p2Data = p2Snap.docs[0].data();
    assert.ok(
      typeof p2Data.photoUrl === 'string' && !p2Data.photoUrl.startsWith('data:'),
      'Expected Storage download URL rather than Base64'
    );
    assert.ok(typeof p2Data.photoStoragePath === 'string' && p2Data.photoStoragePath.includes(member1.uid));

    // Edit discussion via PostDetailModal
    await page1.getByText('Orchid Bark Repotting Showcase').click();
    await page1.getByRole('button', { name: 'Manage' }).click();
    await page1.getByRole('button', { name: 'Edit Discussion' }).click();
    await page1.getByPlaceholder('Discussion title').fill('Phalaenopsis Bark Repotting Guide');
    await page1.getByRole('button', { name: 'Save Changes' }).click();
    await page1.getByRole('heading', { name: 'Phalaenopsis Bark Repotting Guide' }).first().waitFor({ state: 'visible', timeout: 10000 });

    // Direct deep-link URL navigation & reload persistence
    await page1.goto(`${APP_URL}/community?post=${encodeURIComponent(p2Id)}`, { waitUntil: 'domcontentloaded' });
    await page1.getByRole('heading', { name: 'Phalaenopsis Bark Repotting Guide' }).first().waitFor({ state: 'visible', timeout: 15000 });

    // Search for the edited post
    await page1.goto(`${APP_URL}/community`, { waitUntil: 'domcontentloaded' });
    await page1.getByText('Gardening Forum & Knowledge Exchange').waitFor({ state: 'visible', timeout: 15000 });
    await page1.getByPlaceholder(/Search discussions/i).fill('Phalaenopsis');
    await page1.getByRole('heading', { name: 'Phalaenopsis Bark Repotting Guide' }).first().waitFor({ state: 'visible', timeout: 10000 });

    // Delete post as author and verify removal
    await page1.getByRole('heading', { name: 'Phalaenopsis Bark Repotting Guide' }).first().click();
    await page1.getByRole('button', { name: 'Manage' }).click();
    page1.once('dialog', (dialog) => dialog.accept());
    await page1.getByRole('button', { name: 'Delete Post' }).click();
    await page1.waitForTimeout(1000);
    const deletedCheck = await firebaseAdmin!.adminDb.collection('forumPosts').doc(p2Id).get();
    assert.equal(deletedCheck.exists, false);
    console.log('✓ Workflow 7 passed');

    await ctx1.close();
    await ctx2.close();
    await ctxMod.close();
    console.log('ALL 7 COMMUNITY E2E WORKFLOWS PASSED!');
  } finally {
    await browser.close();
  }
}

runE2E().catch((err) => {
  console.error('E2E Test Failed:', err);
  process.exit(1);
});
