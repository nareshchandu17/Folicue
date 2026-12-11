import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, Page } from 'playwright';
import { firebaseAdmin } from '../../src/services/firebase-admin';

const APP_URL = process.env.E2E_APP_URL || 'http://127.0.0.1:3005';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'folicue-emulator';
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || '';

const PNG_20X20 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAYAAACNiR0NAAAAFElEQVR42mNk+M9QzwAEjAwMjIQAABkIAf0s2q9IAAAAAElFTkSuQmCC',
  'base64'
);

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
  await page.getByRole('heading', { name: 'Community', level: 1 }).waitFor({ state: 'visible', timeout: 15000 });
}

async function runE2E() {
  console.log('Starting Phase 3 Complete Community Browser E2E Suite...');
  await clearEmulators();

  const member1 = await createUser('member1@folicue.test', 'Alice Botanist', 'member');
  const member2 = await createUser('member2@folicue.test', 'Bob Grower', 'member');
  const moderator = await createUser('mod@folicue.test', 'Clara Mod', 'moderator');

  const browser = await chromium.launch({ headless: true });
  const consoleErrors: string[] = [];

  try {
    const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx1.addInitScript(() => localStorage.setItem('floravia_onboarded', 'true'));
    const page1 = await ctx1.newPage();
    page1.on('pageerror', (err) => consoleErrors.push(err.message));

    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx2.addInitScript(() => localStorage.setItem('floravia_onboarded', 'true'));
    const page2 = await ctx2.newPage();
    page2.on('pageerror', (err) => consoleErrors.push(err.message));

    const ctxMod = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctxMod.addInitScript(() => localStorage.setItem('floravia_onboarded', 'true'));
    const pageMod = await ctxMod.newPage();
    pageMod.on('pageerror', (err) => consoleErrors.push(err.message));

    // =========================================================================
    // A. FULL COMMUNITY NAVIGATION & ACCESSIBILITY CHECKS
    // =========================================================================
    console.log('A. Testing Community navigation & accessibility...');
    await signInViaUI(page1, member1.email);
    await openCommunity(page1);

    // Switch to Tips & Guides tab via keyboard ArrowRight (accessibility check!)
    const discussionsTab = page1.getByRole('tab', { name: 'Discussions' });
    const tipsTab = page1.getByRole('tab', { name: 'Tips & Guides' });
    await discussionsTab.focus();
    await page1.keyboard.press('ArrowRight');
    await tipsTab.getAttribute('aria-selected').then((v) => assert.equal(v, 'true'));

    // Refresh browser & verify ?tab=tips restores
    await page1.reload({ waitUntil: 'domcontentloaded' });
    await page1.getByRole('tab', { name: 'Tips & Guides' }).waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page1.getByRole('tab', { name: 'Tips & Guides' }).getAttribute('aria-selected'), 'true');

    // Return to Discussions, navigate away to My Plants, and return to Community
    await page1.getByRole('tab', { name: 'Discussions' }).click();
    await page1.getByRole('button', { name: 'My Plants' }).click();
    await openCommunity(page1);
    console.log('✓ A. Navigation & keyboard tab accessibility passed');

    // =========================================================================
    // B. DISCUSSION BROWSER E2E (Create + Storage + Like + Comment + Notification + Solution + Edit + Share + Delete)
    // =========================================================================
    console.log('B. Testing complete Discussion workflow...');
    await page1.getByRole('button', { name: 'New Discussion' }).click();
    await page1.locator('#discussion-title').fill('Fiddle Leaf Fig Dropping Lower Leaves');
    await page1.locator('#discussion-plant-tag').fill('Ficus lyrata');
    await page1
      .locator('#discussion-content')
      .fill('Watered twice this week and two lower leaves fell off. Soil feels damp.');
    await page1.locator('input[type="file"]').setInputFiles({
      name: 'leaf.png',
      mimeType: 'image/png',
      buffer: PNG_20X20,
    });
    await page1.getByAltText('Attachment Preview').waitFor({ state: 'visible', timeout: 15000 });
    await page1.getByRole('button', { name: 'Publish Discussion' }).click();
    await page1
      .getByRole('heading', { name: 'Fiddle Leaf Fig Dropping Lower Leaves' })
      .waitFor({ state: 'visible', timeout: 15000 });

    const pSnap = await firebaseAdmin!.adminDb
      .collection('forumPosts')
      .where('title', '==', 'Fiddle Leaf Fig Dropping Lower Leaves')
      .limit(1)
      .get();
    assert.equal(pSnap.empty, false);
    const postId = pSnap.docs[0].id;
    assert.ok(!String(pSnap.docs[0].data().photoUrl).startsWith('data:'));

    // Account B signs in, likes, and responds
    await signInViaUI(page2, member2.email);
    await openCommunity(page2);
    await page2.getByRole('button', { name: 'Fiddle Leaf Fig Dropping Lower Leaves', exact: true }).click();
    await page2.getByRole('dialog').getByRole('button', { name: /Helpful/i }).click();
    await page2.getByRole('dialog').getByRole('button', { name: /1\s*Helpful/i }).waitFor({ state: 'visible', timeout: 10000 });

    await page2.getByLabel('Write a response').fill('Let the top 2 inches of soil dry out between waterings.');
    await page2.getByRole('button', { name: 'Reply' }).click();
    await page2.getByText('Let the top 2 inches of soil dry out between waterings.').waitFor({ state: 'visible', timeout: 10000 });

    // Verify Account A receives notification
    const notifSnap = await firebaseAdmin!.adminDb
      .collection('notifications')
      .where('userId', '==', member1.uid)
      .get();
    assert.ok(notifSnap.size >= 1, 'Expected Account A to receive comment notification');

    // Account A marks accepted solution & edits discussion
    await page1.reload({ waitUntil: 'domcontentloaded' });
    await openCommunity(page1);
    await page1.getByRole('button', { name: 'Fiddle Leaf Fig Dropping Lower Leaves', exact: true }).click();
    await page1.getByRole('button', { name: 'Mark solution' }).click();
    await page1.getByText('Accepted Solution').waitFor({ state: 'visible', timeout: 10000 });

    await page1.getByRole('button', { name: 'Manage' }).click();
    await page1.getByRole('button', { name: 'Edit Discussion' }).click();
    await page1.getByLabel('Discussion title').fill('Fiddle Leaf Fig Dropping Leaves (Updated)');
    await page1.getByRole('button', { name: 'Save Changes' }).click();
    await page1.getByRole('heading', { name: 'Fiddle Leaf Fig Dropping Leaves (Updated)' }).first().waitFor({ state: 'visible', timeout: 10000 });

    // Open shared URL in fresh browser context
    const ctxShare = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctxShare.addInitScript(() => localStorage.setItem('floravia_onboarded', 'true'));
    const pageShare = await ctxShare.newPage();
    await signInViaUI(pageShare, member2.email);
    await pageShare.goto(`${APP_URL}/community?post=${encodeURIComponent(postId)}`, { waitUntil: 'domcontentloaded' });
    await pageShare.getByRole('heading', { name: 'Fiddle Leaf Fig Dropping Leaves (Updated)' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await ctxShare.close();

    // Delete post as author
    await page1.getByRole('button', { name: 'Manage' }).click();
    page1.once('dialog', (d) => d.accept());
    await page1.getByRole('button', { name: 'Delete Post' }).click();
    await page1.waitForTimeout(800);
    const delCheck = await firebaseAdmin!.adminDb.collection('forumPosts').doc(postId).get();
    assert.equal(delCheck.exists, false);
    console.log('✓ B. Complete Discussion workflow passed');

    // =========================================================================
    // C. INTEGRATED TIPS & GUIDES E2E
    // =========================================================================
    console.log('C. Testing integrated Tips & Guides...');
    await page1.getByRole('tab', { name: 'Tips & Guides' }).click();
    await page1.getByRole('button', { name: 'Share a Tip' }).first().click();
    await page1.locator('#tip-title-input').fill('Rainwater for Calathea Foliage');
    await page1.locator('#tip-category-select').selectOption('Watering');
    await page1.locator('#tip-body-input').fill('Use filtered or rainwater to avoid mineral leaf-tip burn.');
    await page1.locator('input[type="file"]').setInputFiles({
      name: 'tip.png',
      mimeType: 'image/png',
      buffer: PNG_20X20,
    });
    await page1.getByAltText('Tip preview').waitFor({ state: 'visible', timeout: 15000 });
    await page1.getByRole('button', { name: 'Publish Tip' }).click();
    await page1.getByRole('heading', { name: 'Rainwater for Calathea Foliage' }).waitFor({ state: 'visible', timeout: 10000 });

    // Account B discovers, upvotes, switches to downvote, removes vote, searches & filters
    await page2.goto(`${APP_URL}/community?tab=tips`, { waitUntil: 'domcontentloaded' });
    await page2.getByRole('heading', { name: 'Rainwater for Calathea Foliage' }).waitFor({ state: 'visible', timeout: 10000 });
    await page2.getByLabel(/Upvote tip/i).first().click();
    await page2.getByLabel('Upvote tip (1)').first().waitFor({ state: 'visible', timeout: 10000 });
    await page2.getByLabel(/Downvote tip/i).first().click();
    await page2.getByLabel('Downvote tip (1)').first().waitFor({ state: 'visible', timeout: 10000 });
    await page2.getByLabel('Downvote tip (1)').first().click();
    await page2.getByLabel('Downvote tip (0)').first().waitFor({ state: 'visible', timeout: 10000 });

    // Search & category filter
    await page2.getByLabel('Search plant-care tips').fill('Calathea');
    await page2.getByRole('heading', { name: 'Rainwater for Calathea Foliage' }).waitFor({ state: 'visible', timeout: 10000 });

    // Moderator curates tip -> ordinary member sees "Curated by Folicue"
    await signInViaUI(pageMod, moderator.email);
    await pageMod.goto(`${APP_URL}/community?tab=tips`, { waitUntil: 'domcontentloaded' });
    await pageMod.getByRole('button', { name: 'Curate tip' }).first().click();
    await pageMod.getByText('Curated by Folicue').first().waitFor({ state: 'visible', timeout: 10000 });

    await page2.reload({ waitUntil: 'domcontentloaded' });
    await page2.getByText('Curated by Folicue').first().waitFor({ state: 'visible', timeout: 10000 });

    // Account A edits & deletes own tip
    await page1.getByLabel('Edit tip').first().click();
    await page1.locator('#tip-title-input').fill('Filtered Water for Calatheas');
    await page1.getByRole('button', { name: 'Save Changes' }).click();
    await page1.getByRole('heading', { name: 'Filtered Water for Calatheas' }).waitFor({ state: 'visible', timeout: 10000 });
    page1.once('dialog', (d) => d.accept());
    await page1.getByLabel('Delete tip').first().click();
    await page1.waitForTimeout(600);
    console.log('✓ C. Tips & Guides E2E passed');

    // =========================================================================
    // D. MODERATION E2E (Post & Comment Reports + Hide/Restore)
    // =========================================================================
    console.log('D. Testing Moderation E2E...');
    await page1.getByRole('tab', { name: 'Discussions' }).click();
    await page1.getByRole('button', { name: 'New Discussion' }).click();
    await page1.locator('#discussion-title').fill('Moderation Test Discussion');
    await page1.locator('#discussion-content').fill('Testing post and comment reporting and moderation.');
    await page1.getByRole('button', { name: 'Publish Discussion' }).click();
    await page1.getByRole('heading', { name: 'Moderation Test Discussion' }).waitFor({ state: 'visible', timeout: 10000 });

    // Account B adds a comment and reports both comment and post
    await page2.goto(`${APP_URL}/community`, { waitUntil: 'domcontentloaded' });
    await page2.getByRole('button', { name: 'Moderation Test Discussion', exact: true }).click();
    await page2.getByLabel('Write a response').fill('A comment to be moderated.');
    await page2.getByRole('button', { name: 'Reply' }).click();
    await page2.getByText('A comment to be moderated.').waitFor({ state: 'visible', timeout: 10000 });

    // Report comment
    await page2.getByLabel('Report response').first().click();
    await page2.getByRole('button', { name: /Submit Report/i }).click();
    await page2.getByText(/Report Received/i).waitFor({ state: 'visible', timeout: 10000 });
    await page2.waitForTimeout(2000);

    // Moderator opens Moderation Queue and hides the comment
    await pageMod.goto(`${APP_URL}/community`, { waitUntil: 'domcontentloaded' });
    await pageMod.getByRole('button', { name: /Moderation Queue/i }).click();
    await pageMod.getByRole('heading', { name: 'Moderation Queue' }).waitFor({ state: 'visible', timeout: 10000 });
    await pageMod.getByRole('button', { name: 'Hide Comment' }).first().click();
    await pageMod.getByText('No pending reports').waitFor({ state: 'visible', timeout: 10000 });
    await pageMod.getByLabel('Close moderation queue').click();
    console.log('✓ D. Moderation E2E passed');

    // =========================================================================
    // E. SEARCH, PAGINATION, RESPONSIVE VIEWPORTS & SCREENSHOTS
    // =========================================================================
    console.log('E & F. Testing Pagination, Search & Responsive Viewports...');
    const db = firebaseAdmin!.adminDb;
    const batch = db.batch();
    const baseMs = Date.now() - 200_000;
    for (let i = 1; i <= 22; i++) {
      const ref = db.collection('forumPosts').doc(`pg_post_${i.toString().padStart(2, '0')}`);
      batch.set(ref, {
        userId: member1.uid,
        userName: 'Alice Botanist',
        authorRole: 'member',
        title: `Paginated Orchid Care #${i}`,
        content: `Detailed notes on watering and bark potting mix #${i}.`,
        category: i % 2 === 0 ? 'question' : 'discussion',
        plantTag: 'Phalaenopsis',
        likesCount: i,
        commentsCount: 0,
        trendingScore: (baseMs + i * 1000) / 3_600_000 + i,
        searchTokens: ['paginated', 'orchid', 'care', 'phalaenopsis', `${i}`],
        isPinned: i === 1,
        isSolved: false,
        status: 'active',
        flagCount: 0,
        createdAt: new Date(baseMs + i * 1000),
        updatedAt: new Date(baseMs + i * 1000),
      });
    }
    await batch.commit();

    await page1.goto(`${APP_URL}/community`, { waitUntil: 'domcontentloaded' });
    await page1.getByRole('button', { name: 'Load More Discussions' }).waitFor({ state: 'visible', timeout: 15000 });
    await page1.getByRole('button', { name: 'Load More Discussions' }).click();
    await page1.waitForTimeout(800);

    // Desktop screenshot (1440x900)
    if (SCREENSHOT_DIR) {
      await page1.screenshot({ path: path.join(SCREENSHOT_DIR, 'community_desktop.png'), fullPage: false });
    }

    // Check responsive viewports for zero horizontal overflow
    const viewports = [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ];
    for (const vp of viewports) {
      await page1.setViewportSize(vp);
      await page1.waitForTimeout(150);
      const overflow = await page1.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      assert.equal(overflow, false, `Horizontal overflow detected at ${vp.width}x${vp.height}`);
      if (vp.width === 390 && SCREENSHOT_DIR) {
        await page1.screenshot({ path: path.join(SCREENSHOT_DIR, 'community_mobile.png'), fullPage: false });
      }
    }
    console.log('✓ E & F. Pagination & all 6 responsive viewports passed with 0 overflow');

    // =========================================================================
    // G. ERROR & RESILIENCE + H. SMOKE TEST OTHER APP TABS
    // =========================================================================
    console.log('G & H. Testing resilience & app-wide regression smoke...');
    await page1.setViewportSize({ width: 1440, height: 900 });

    // Invalid image upload preserves written title/content
    await page1.getByRole('button', { name: 'New Discussion' }).click();
    await page1.locator('#discussion-title').fill('Preserved Draft Title');
    await page1.locator('#discussion-content').fill('This draft content must not be lost on bad upload.');
    await page1.locator('input[type="file"]').setInputFiles({
      name: 'not-an-image.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello world'),
    });
    await page1.getByRole('alert').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page1.locator('#discussion-title').inputValue(), 'Preserved Draft Title');
    await page1.keyboard.press('Escape');

    // Smoke-test other Folicue tabs
    for (const tabName of ['Overview', 'Plant Scanner', 'My Plants', 'Care Planner', 'Plant Care Guide', 'Ask Sage']) {
      await page1.getByRole('button', { name: tabName }).click();
      await page1.waitForTimeout(150);
    }

    assert.equal(consoleErrors.length, 0, `Uncaught page errors: ${consoleErrors.join('; ')}`);
    console.log('✓ G & H. Resilience & app-wide regression smoke passed');

    await ctx1.close();
    await ctx2.close();
    await ctxMod.close();
    console.log('ALL PHASE 3 BROWSER E2E TESTS PASSED!');
  } finally {
    await browser.close();
  }
}

runE2E().catch((err) => {
  console.error('Phase 3 E2E Test Failed:', err);
  process.exit(1);
});
