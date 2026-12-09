<?php

namespace App\Support;

/** Published-content validation shared by public pages. Ported from home-page-content.ts. */
final class ManagedContent
{
    public const DEFAULT_GUIDELINES = <<<'TEXT'
# What you can list
Student-made goods, pre-loved items, and skills-based services such as design, tutoring and IT help.

# What gets a closer look
Food, drinks, printing and school supplies may overlap with campus establishments. A campus reviewer checks these before they appear, and may restrict them under the campus rules.

# Not allowed
Paid cheating or impersonation, harassment, and anything prohibited by campus or national rules.

# Meeting and paying
You and the other person agree on payment and handoff. Meet at a campus pickup spot where possible. The marketplace never holds money.
Meet in a busy campus spot during the day, check the item before you pay, never send money in advance, and keep the conversation in CPSU Market.

# Getting started
Click Sign in and enter the CPSU email and password given to you. There is no sign-up page. If you have no account or forgot your password, contact the marketplace administrator.
New accounts start as Pending review while a campus reviewer checks your CPSU affiliation. You can browse, save listings and message sellers right away. Opening a store, requesting items and rating stores unlock once you are verified. Check your status under Profile, CPSU affiliation.
To install the app, click Install app in the header. On iPhone, open the site in Safari, tap Share, then Add to Home Screen.

# Finding listings
Click Explore, type a word in Search listings and click Search.
Use Filters to narrow by listing type, campus, category, condition and price, and Sort by to show the newest or the lowest or highest price first. Clear all filters starts over.
Click Save on a card, or the heart on a listing photo, to keep it for later. Find it again in your account menu under Saved listings.

# Buying an item or service
1. Open the listing. Under Message the seller, pick a suggestion or write your question, then click Send message. Replies appear in Inbox and in Notifications.
2. When you have agreed, click Request item or Request service. The request appears in Transactions as Awaiting seller.
3. The seller accepts or declines. Once accepted, open the transaction, choose a meetup pin on the map, and fill in Meeting spot and Agreed day and time. Never use a home address. Both of you click Confirm meetup.
4. Meet on campus, check the item, and pay the seller directly.
5. Both of you click Confirm exchange. The transaction becomes Completed.
6. Optional: open the completed transaction and rate the store from 1 to 5 stars. A campus reviewer checks ratings before they appear.
To stop a deal, click Withdraw request while it is waiting, or Cancel transaction later, and give a short reason.

# Selling
1. Click Sell. Verified students open a store by entering a store name and description, then clicking Open store.
2. Click New listing and choose Product or Service. Fill in title, category, description and price, and for products the stock and condition.
3. Add 1 to 5 photos (JPEG, PNG or WebP, up to 3 MB each), choose a cover photo, and click Save draft.
4. In Your listings, click Submit for review. A campus reviewer approves it, requests changes or rejects it, and you get a notification with the reason. Fix a listing marked Changes requested with Edit, then submit it again.
5. When a buyer sends a request, open Transactions, click View details, then Accept request or Decline request. Accepting reserves one item for that buyer.
Mark a listing Reserved or Sold (final) from Your listings. Sold cannot be undone; use Sell again to list the same thing. Products expire after 30 days; click Renew to extend them. Changing the title, description, category or photos of a published listing sends it back for review.

# Messages and notifications
Open Inbox from the header or the yellow Chat button. Swipe a conversation, or use its menu, to mute or delete it. End chat closes a conversation for both of you.
The bell opens Notifications. To get alerts on your phone or computer, open Notification preferences, click Enable alerts and allow notifications when the browser asks.

# Reporting a problem
Click Report this listing on a listing, or Report this seller on a store page. Choose a reason, add details of at least 10 characters, and click Send report.
A campus reviewer investigates and records the outcome. The seller is not told who reported them.

# Troubleshooting
Your CPSU affiliation is still being verified: wait for a campus reviewer, and watch Profile and Notifications for the decision.
Add at least one photo and a price before submitting: edit the draft, add them, save, then submit again.
A photo is refused: use JPEG, PNG or WebP files of 3 MB or less, with no more than 5 photos per listing.
You are offline: reconnect to the internet, then click Retry.
Alerts do not arrive: enable them under Notification preferences and allow notifications in your browser settings. On iPhone, install the app first.
Cannot sign in or forgot your password: contact the marketplace administrator.
TEXT;

    public const IMAGE_SLOTS = ['hero', 'steps', 'cta'];

    private const LINES = [
        'heroEyebrow' => 70, 'heroLine1' => 70, 'heroAccent' => 12, 'heroLine2' => 70, 'heroLine3' => 70,
        'searchHeading' => 100, 'categoryHeading' => 70, 'trustHeading' => 100, 'trustAccent' => 70,
        'stepsEyebrow' => 70, 'stepsHeading' => 80, 'stepsAccent' => 70, 'ctaHeading' => 100,
    ];

    private const COPY_KEYS = [
        'heroEyebrow', 'heroLine1', 'heroAccent', 'heroLine2', 'heroLine3', 'heroBody', 'searchHeading', 'categoryHeading',
        'trustHeading', 'trustAccent', 'trustItems', 'stepsEyebrow', 'stepsHeading', 'stepsAccent', 'steps', 'ctaHeading', 'ctaBody',
    ];

    /** Validated plain-text admin input. HTML markup is rejected. */
    public static function plainInput(array $body, string $field, int $max): string
    {
        return self::plain($body[$field] ?? null, $max) ?? throw ApiInput::invalid($field, 'HTML markup is not allowed', 'custom');
    }

    private static function plain(mixed $value, int $max): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $text = ApiInput::trim($value);
        $length = ApiInput::length($text);

        return $length >= 1 && $length <= $max && preg_match('/[<>]/', $text) !== 1 ? $text : null;
    }

    private static function line(mixed $value, int $max): ?string
    {
        $text = self::plain($value, $max);

        return $text !== null && preg_match('/[\r\n]/', $text) !== 1 ? $text : null;
    }

    private static function sameKeys(mixed $value, array $keys): bool
    {
        if (! is_array($value) || count($value) !== count($keys)) {
            return false;
        }

        return array_diff($keys, array_map('strval', array_keys($value))) === [];
    }

    /** Returns the cleaned snapshot, or null when stored content is invalid. */
    public static function parseHomePage(mixed $snapshot): ?array
    {
        if (! self::sameKeys($snapshot, ['copy', 'images']) || ! self::sameKeys($snapshot['images'], self::IMAGE_SLOTS)) {
            return null;
        }

        $copy = self::parseCopy($snapshot['copy']);
        if ($copy === null) {
            return null;
        }

        $images = [];
        foreach (self::IMAGE_SLOTS as $slot) {
            $image = $snapshot['images'][$slot];
            if ($image !== null && (! is_string($image) || ApiInput::length($image) < 1 || ApiInput::length($image) > 512)) {
                return null;
            }
            $images[$slot] = $image;
        }

        return ['copy' => $copy, 'images' => $images];
    }

    public static function parseCopy(mixed $source): ?array
    {
        if (! self::sameKeys($source, self::COPY_KEYS)) {
            return null;
        }

        $copy = [];
        foreach (self::COPY_KEYS as $key) {
            if (isset(self::LINES[$key])) {
                $copy[$key] = self::line($source[$key], self::LINES[$key]);
                if ($copy[$key] === null) {
                    return null;
                }
            }
        }
        $copy['heroBody'] = self::plain($source['heroBody'], 240);
        $copy['ctaBody'] = self::plain($source['ctaBody'], 180);
        if ($copy['heroBody'] === null || $copy['ctaBody'] === null) {
            return null;
        }

        if (! is_array($source['trustItems']) || ! array_is_list($source['trustItems']) || count($source['trustItems']) !== 4) {
            return null;
        }
        $copy['trustItems'] = [];
        foreach ($source['trustItems'] as $item) {
            $text = self::line($item, 100);
            if ($text === null) {
                return null;
            }
            $copy['trustItems'][] = $text;
        }

        if (! is_array($source['steps']) || ! array_is_list($source['steps']) || count($source['steps']) !== 3) {
            return null;
        }
        $copy['steps'] = [];
        foreach ($source['steps'] as $step) {
            if (! self::sameKeys($step, ['title', 'body'])) {
                return null;
            }
            $title = self::line($step['title'], 70);
            $body = self::plain($step['body'], 160);
            if ($title === null || $body === null) {
                return null;
            }
            $copy['steps'][] = ['title' => $title, 'body' => $body];
        }

        return array_replace(array_flip(self::COPY_KEYS), $copy);
    }

    public static function defaultHomePage(): array
    {
        $defaults = json_decode((string) file_get_contents(resource_path('shared/home-page-defaults.json')), true, 16, JSON_THROW_ON_ERROR);

        return self::parseHomePage($defaults) ?? throw new \RuntimeException('Default home page content is invalid.');
    }

    public static function publicHomePage(array $snapshot, int $revision, string $imageBase = '/api/v1/home-page/images'): array
    {
        $images = [];
        foreach (self::IMAGE_SLOTS as $slot) {
            $images[$slot] = $snapshot['images'][$slot] ? "{$imageBase}/{$slot}?v={$revision}" : null;
        }

        return ['copy' => $snapshot['copy'], 'images' => $images];
    }
}
