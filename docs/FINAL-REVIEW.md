# Grid V101 UI review

The source HTML in this folder's parent matches the uploaded mobile design. Its SHA-256 is `64484c737c2fd98807f37483d834d07d73cf68b1ab32cf0d623f6a8f499ae323`.

## Coverage

The [screen index](SCREEN-COVERAGE.md) identifies 136 original phone frames, five additional proposal steps and 143 related detail or tab states. Each has a native layout file. Screens 0 through 140 include separate 360, 390 and 412 layouts. Additional states use their 390 layout scaled to the phone.

- Reopened the HTML frames and checked text order, field values and image identifiers across 423 layouts. Whitespace was normalized for line wraps. Three long note fields were joined into editable multiline controls. The proposal date follows the device date.
- Checked the registered font variants, image files, SVG references, route targets and compressed layout data with `npm run check:screens`. The Inter, Cormorant Garamond and JetBrains Mono resources are bundled locally.
- Mounted 284 states at 390px and 141 at each of 360px and 412px in Chromium using Expo web. Measured visible text nodes for horizontal overflow. The final pass found none above a one-pixel tolerance. Virtualized offscreen rows and native platform rendering can differ.
- Exercised the six-step proposal form through Admin preview, including removing the default customer logo. Image selection uses the device photo picker. Local URIs are for preview and should be uploaded before sharing records between devices.
- Clean dependency installation, TypeScript checking, 1,029 Jest tests and Metro exports for Android, iOS and web passed.

## Review on a phone

Start with Explore V101 screens for the design examples. Open UI Preview Mode for the editable workspace. The workspace retains role controls, back navigation, live calculations and local records. Its data and layout may differ from the fixed examples. Physical device rendering, gallery permissions, external delivery and live backend behavior were not tested. Some existing actions, including the proposal document package buttons, still use demo messages. See [API integration](API-INTEGRATION.md) for the data boundaries.
