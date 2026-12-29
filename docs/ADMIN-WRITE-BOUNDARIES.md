# Admin write boundaries

## Single-site draft author

The Roles screen owns one optional native role, wpessential_draft_author. Create it with read, toggle edit_posts, or remove it while it has no users. The operator must hold manage_options, promote_users and edit_posts. A site lock serializes changes. The ownership record fingerprints the exact native definition. Foreign changes, membership, the site default, multisite and stale form states block editing. No existing roles or accounts are migrated. Restore the reader setting or delete the unused role to undo the change.

## Dashboard text

Use Create draft, review the title and text, then Publish widget. Published text is visible to dashboard users. Return to draft removes it from registration. Publication requires manage_options and publish_posts, a matching revision, checksum and a valid site-only literal blueprint. There is no public REST mutation. Other widget definitions retain their existing lifecycle.
