# Accessible Booking Calendar

Accessible Booking Calendar is a lightweight WordPress plugin that provides a fully keyboard- and screen reader–friendly booking experience using a modal dialog and custom calendar.

The plugin is built with WCAG 2.2 AA principles in mind and focuses on predictable interaction, clear focus management, and usable date/time selection across desktop, mobile, and assistive technologies.

## Features

- Accessible modal dialog with focus trapping and escape handling
- Keyboard-navigable calendar grid with clear disabled states
- Screen reader announcements for month changes, date and time selection
- High-contrast focus indicators and visible state changes
- Mobile-friendly time selection (radio-based picker for small screens)
- Configurable availability rules (weekends, blackout dates, blocked times)
- Timezone-aware scheduling logic
- Fully themeable via CSS variables

## Accessibility highlights

- Uses semantic roles (`dialog`, `grid`, `radiogroup`)
- Supports `:focus-visible` with robust fallbacks
- Avoids focus loss on dynamic updates
- Forced-colors and prefers-color-scheme supported
- iOS VoiceOver and on-screen keyboard handling included

## Installation

1. Download or clone this repository.
2. Upload the plugin folder to `/wp-content/plugins/`.
3. Activate **Accessible Booking Calendar** from the WordPress admin.
4. Add the booking trigger/button to your page where needed.

## Basic usage

The plugin opens a booking modal when the configured trigger element is activated.

Selected date and time values are stored in hidden form fields and submitted with the booking form.

All required strings and settings are configurable via the plugin’s PHP configuration output.

## Customisation

Visual customisation is handled primarily through CSS variables defined in `abc-booking.css`.

You can override colors, border radii, and focus styles without modifying plugin logic.

JavaScript behaviour is isolated in `abc-booking.js` and avoids framework dependencies.

## Browser and AT support

Tested with:
- NVDA + Firefox
- JAWS + Chrome
- VoiceOver (macOS and iOS)
- Keyboard-only navigation
- Touch devices

## License

This plugin is released under the GPL-2.0-or-later license.
