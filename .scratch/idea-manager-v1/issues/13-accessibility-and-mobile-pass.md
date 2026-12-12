# 13: Accessibility and mobile pass

**What to build:** The finished v1 meets WCAG 2.2 AA in both themes, adding Ideas works well on a phone, and the e2e suite covers every core flow in the spec.

**Blocked by:** 04, 07, 08, 10, 11

**Status:** ready-for-agent

- [ ] axe accessibility checks run in the Playwright flows in both light and dark themes, with no violations
- [ ] Every token colour pair (text, Status stamps, accent, rules on both surfaces) is checked against AA contrast in both themes. Failing values are adjusted and ADR 0004's palette table is updated to match
- [ ] Reduced motion turns off all motion (drag lift, stamp press)
- [ ] Dashboard and Idea page are usable at 375 px wide. The add form is comfortable on a phone (touch targets, no horizontal scroll)
- [ ] Any spec Playwright flow not already covered by earlier tickets is added, and the full suite passes in CI
