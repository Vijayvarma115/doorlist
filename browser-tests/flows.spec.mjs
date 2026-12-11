import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

async function capture(page, name) {
  if (process.env.CAPTURE_DOCS === '1') {
    mkdirSync('docs/screenshots', { recursive: true });
    await page.screenshot({ path: 'docs/screenshots/' + name + '.png', animations: 'disabled' });
  }
}
async function register(page, email) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('a-test-passphrase');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The programme.' })).toBeVisible();
}

test('attendee registers, filters, books two seats, signs back in and cancels', async ({
  page,
}) => {
  await page.goto('/');
  await capture(page, 'account');
  const email = 'listener@example.test';
  await register(page, email);
  const show = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Night Shift Listening Club' }) });
  await expect(show).toContainText('36 seats left');
  await capture(page, 'programme');
  await expect(page.getByRole('button', { name: 'Sold out' })).toBeDisabled();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Venue', { exact: true }).fill('Cubbon');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The Sunday Relay' })).toBeVisible();
  await expect(show).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await show.getByRole('button', { name: 'Book tickets' }).click();
  await page.getByLabel('Number of tickets').fill('2');
  await expect(page.getByRole('dialog')).toContainText('₹900');
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByRole('heading', { name: 'My bookings.' })).toBeVisible();
  await expect(page.getByRole('article')).toContainText('2 tickets');
  await expect(page.getByRole('article')).toContainText('confirmed');
  await capture(page, 'booking');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('a-test-passphrase');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(show).toContainText('34 seats left');
  await page.getByRole('link', { name: 'My bookings' }).click();
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('button', { name: 'Confirm cancellation' }).click();
  await expect(page.getByRole('article')).toContainText('cancelled');
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Programme', exact: true }).click();
  await expect(show).toContainText('36 seats left');
});

test('organiser creates, edits, adds inventory and deletes an event', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email address').fill('organiser@example.test');
  await page.getByLabel('Password', { exact: true }).fill('local-test-account');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Box office' }).click();
  await expect(page.getByText('Night Shift Listening Club')).toBeVisible();
  await capture(page, 'organiser');
  await page.getByRole('button', { name: 'Add event', exact: true }).click();
  const form = page.getByRole('dialog');
  const future = new Date();
  future.setFullYear(future.getFullYear() + 1);
  for (const [label, value] of Object.entries({
    'Event name': 'Midnight Practice',
    'Event code': 'TEST-01',
    Category: 'Theatre',
    Venue: 'Practice Hall',
    'Start date and time (local)': future.toISOString().slice(0, 16),
    'Ticket price (₹)': '90',
    'Available seats': '12',
  }))
    await form.getByLabel(label, { exact: true }).fill(value);
  await form.getByRole('button', { name: 'Create event' }).click();
  const row = page.getByRole('article').filter({ hasText: 'Midnight Practice' });
  await expect(row).toContainText('12 seats left');
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  await form.getByLabel('Venue').fill('East Studio');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(row).toContainText('East Studio');
  await row.getByRole('button', { name: 'Add seats' }).click();
  await form.getByLabel('Seats to add').fill('3');
  await form.getByRole('button', { name: 'Add seats' }).click();
  await expect(row).toContainText('15 seats left');
  await row.getByRole('button', { name: 'Delete' }).click();
  await form.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(row).toHaveCount(0);
});

test('mobile programme and checkout fit a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await register(page, 'mobile@example.test');
  await expect(page.getByRole('heading', { name: 'Night Shift Listening Club' })).toBeVisible();
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(await fits()).toBeTruthy();
  await capture(page, 'mobile');
  await page.getByRole('button', { name: 'Book tickets' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await fits()).toBeTruthy();
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByRole('heading', { name: 'My bookings.' })).toBeVisible();
  await expect(page.getByRole('article')).toContainText('confirmed');
});
