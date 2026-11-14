# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Pre-build. Spec written, repo docs set up, `.gitignore` in place. No code yet.

## Next time

Outlook bridge settled (shared calendar link in, nothing written back). Next: start Phase 1 planning.

## To do

- [ ] **Outlook publish check** (before Phase 2): in Outlook on the web, go to Settings → Calendar → Shared calendars → "Publish a calendar." See whether it's enabled for your account and whether it'll publish "all details." If it is, the link it gives you is a secret. Don't paste it anywhere public.
- [ ] **Apple Developer decision** (before Phase 3): $99/yr paid program vs. a free Apple ID plus a borrowed Mac. See notes below.

## Done

- Template output styles removed from the repo (they were overriding your personal hobby/scholarly styles)
- `.gitignore` added

## Good to know

**Installing on Katie's iPhone without the App Store.** Nothing *legal* stops you. The limits come from Apple's code signing (enforced by iOS itself) and its account terms.
- *Free Apple ID:* you can install your own app on your own phone. It stops working after 7 days and has to be re-signed. There's also a small cap on apps and devices. Push notifications can't be signed on free accounts (reports mostly agree on this). Widget data sharing (App Groups) is shaky on free accounts.
  - Re-signing can be done from Linux (Sideloader, SideStore) instead of a Mac. Building the app in the first place needs macOS, but GitHub's free Mac build machines for public repos could do that.
- *Paid Developer Program ($99/yr):* installs last a year (or use TestFlight). Push works. Expo's cloud build service (EAS) builds and signs the app, so no Mac is needed.
- *Jailbreaking* is legal in the US under a Copyright Office exemption (renewed Oct 2024, runs to Oct 2027). It isn't practical on current iOS, though. It also breaks Apple's software license, which is a contract problem, not a crime.
