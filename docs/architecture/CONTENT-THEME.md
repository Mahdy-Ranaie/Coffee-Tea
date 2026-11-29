# Content theme

The owner approved the Complete Content Theme Refactoring requirements. Include the approved behavior below when synchronizing Prompt02 sections 1 and 2 and Prompt03 section 2 at the next consolidated pre-commit review.

## Approved behavior

- Modern Blue, Classic Coffee and Classic Tea are the available content families. Modern Blue and System remain the defaults.
- Persist content color and display mode independently. System follows the device color scheme and applies the corresponding light or dark version of the selected family to the page canvas and application surfaces.
- Explicit Light uses a white page canvas. Explicit Dark uses a black page canvas. In both modes, components retain their selected family for the active brightness.
- Apply the family to shared surfaces, controls, tables, links, decorative accents, focus indicators and dialogs. Preserve the semantic colors for success, warning, error and information across families.

## Implementation

The root layout resolves separate display and color cookies and exposes both as HTML data attributes. CSS selects the family tokens at that root, so layouts and portaled dialogs inherit them. The display attribute and the device preference determine brightness. Only an explicit Light or Dark choice overrides the page canvas color.

The palette in `src/app/globals.css` retains the previously approved primary pairs. Modern Blue uses `#215a97` and `#9cc8fb`, Classic Coffee uses `#765335` and `#e1b280`, and Classic Tea uses `#39734d` and `#86c99a`. Status colors are defined centrally and vary by brightness.
