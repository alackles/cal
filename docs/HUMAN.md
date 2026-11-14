# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Pre-build. Spec written, repo docs set up, `.gitignore` in place. No code yet.

## Next time

Decide how the Outlook bridge works (see "Outlook access" below), then start Phase 1 planning.

## To do

- [ ] **Outlook access test** (before Phase 2, sooner is better): find out whether Lawrence's tenant lets you personally approve a third-party app reading and writing your calendar, or whether it needs IT admin approval. Claude can make a tiny test app registration with you when you're ready; it takes about 15 minutes.
- [ ] **Outlook publish check**: in Outlook on the web, go to Settings → Calendar → Shared calendars → "Publish a calendar." See whether it's enabled for your account and whether it'll publish "all details." If it is, the link it gives you is a secret. Don't paste it anywhere public.
- [ ] **Apple Developer decision** (before Phase 3): $99/yr paid program vs. a free Apple ID plus a borrowed Mac. See notes below.

## Done

- Template output styles removed from the repo (they were overriding your personal hobby/scholarly styles)
- `.gitignore` added

## Good to know

**Installing on Katie's iPhone without the App Store.** Possible two ways:
- *Free Apple ID + a Mac with Xcode:* works, but the install expires after 7 days and has to be redone from the Mac. Push notifications aren't available on free accounts. Widgets may also be limited.
- *Paid Developer Program ($99/yr):* installs last a year (or use TestFlight). Push works. Expo's cloud build service (EAS) can build and sign the app, so you don't need a Mac at all.
