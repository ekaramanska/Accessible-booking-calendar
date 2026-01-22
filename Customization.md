# Customization Guide

Advanced customization guide for developers who want to extend or modify the Accessible Booking Calendar plugin.

---

## Table of Contents

1. [CSS Customization](#css-customization)
2. [JavaScript Customization](#javascript-customization)
3. [PHP Hooks & Filters](#php-hooks--filters)
4. [Database Structure](#database-structure)
5. [Email Templates](#email-templates)
6. [Translation](#translation)
7. [Common Customizations](#common-customizations)

---

## CSS Customization

### Using CSS Variables

The plugin uses CSS custom properties (variables) that you can override:

```css
:root {
  /* Colors */
  --abc-primary: #2F3A4A;        /* Primary brand color */
  --abc-primary-2: #27313E;      /* Darker primary variant */
  --abc-accent: #C4B5FD;         /* Accent color */
  --abc-text: #121212;           /* Text color */
  --abc-bg: #FAFAFC;             /* Background */
  --abc-muted: #5B6573;          /* Muted text */
  --abc-base-3: #EEF1F6;         /* Light gray */
  --abc-border: #D6DAE3;         /* Border color */
  
  /* Layout */
  --abc-radius: 16px;            /* Border radius */
  
  /* Focus/Interaction */
  --abc-ring-outer: 3px solid var(--abc-accent);
  --abc-focus-contrast: #fff;
  
  /* Errors */
  --abc-danger: #9F2A23;
  --abc-danger-ink: #6E1E1E;
  --abc-danger-bg: #FCECEF;
  --abc-danger-border: #F3C6C9;
}

/* Dark mode variables */
@media (prefers-color-scheme: dark) {
  :root {
    --abc-primary: #4A5A6F;      /* Lighter for dark backgrounds */
    --abc-accent: #D8CCFF;       /* Lighter accent */
    --abc-text: #E2E6ED;
    --abc-bg: #0F1319;
  }
}
```

### Where to Add Custom CSS

**Option 1: Theme Stylesheet**
```css
/* In your theme's style.css */
#abc-booking-modal .abc-button {
  /* Your customizations */
}
```

**Option 2: WordPress Customizer**
```
Appearance → Customize → Additional CSS
```

**Option 3: Child Theme**
```css
/* In child-theme/style.css */
@import url('../parent-theme/style.css');

/* Your customizations */
:root {
  --abc-primary: #FF6B6B;
}
```

---

### Common CSS Customizations

#### Change Modal Width

```css
#abc-booking-modal .abc-modal__panel {
  width: min(900px, calc(100% - 24px)); /* Default: 800px */
}
```

#### Change Modal Height

```css
#abc-booking-modal .abc-modal__panel {
  max-height: 95vh; /* Default: 92vh */
}
```

#### Custom Button Styling

```css
/* Submit button */
#abc-booking-modal .abc-submit {
  padding: 1rem 2rem;
  font-size: 1.1rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* Clear form button */
#abc-booking-modal .abc-clear-form {
  opacity: 0.7;
}
```

#### Custom Calendar Styling

```css
/* Calendar header */
#abc-booking-modal .abc-cal-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

/* Calendar dates */
#abc-booking-modal .abc-cal-day {
  font-weight: 500;
  transition: all 0.2s ease;
}

/* Selected date */
#abc-booking-modal .abc-cal-day[aria-selected="true"] {
  transform: scale(1.05);
}
```

#### Change Font

```css
#abc-booking-modal {
  font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif;
}

#abc-booking-modal .abc-modal-title {
  font-family: 'Playfair Display', Georgia, serif;
}
```

#### Custom Animation

```css
/* Modal entrance animation */
#abc-booking-modal:not([hidden]) {
  animation: fadeInScale 0.3s ease-out;
}

@keyframes fadeInScale {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
```

#### Mobile Responsiveness

```css
@media (max-width: 560px) {
  #abc-booking-modal .abc-modal__panel {
    padding: 16px;
    width: calc(100% - 16px);
  }
  
  #abc-booking-modal .abc-modal-title {
    font-size: 1.5rem;
  }
}
```

---

## JavaScript Customization

### Accessing Plugin Configuration

```javascript
// Plugin config is available globally
const config = window.ABC_BOOKING;

console.log(config.tz);           // Business timezone
console.log(config.dayStart);     // Day start time
console.log(config.slotMinutes);  // Slot duration
```

### Custom Validation

Add client-side validation before form submission:

```javascript
document.addEventListener('DOMContentLoaded', function() {
  const modal = document.getElementById('abc-booking-modal');
  
  if (modal) {
    const form = modal.querySelector('.abc-form');
    
    form.addEventListener('submit', function(e) {
      // Custom validation
      const website = document.getElementById('abc-website');
      
      if (website.value && !isValidUrl(website.value)) {
        e.preventDefault();
        alert('Please enter a valid website URL');
        website.focus();
        return false;
      }
    });
  }
});

function isValidUrl(string) {
  try {
    new URL(string);
    return true;
  } catch (_) {
    return false;
  }
}
```

### Track Bookings with Google Analytics

```javascript
document.addEventListener('DOMContentLoaded', function() {
  const modal = document.getElementById('abc-booking-modal');
  
  if (modal) {
    // Track modal open
    const openButton = document.querySelector('.abc-booking-open');
    if (openButton) {
      openButton.addEventListener('click', function() {
        // Google Analytics 4
        gtag('event', 'booking_modal_opened', {
          event_category: 'Booking',
          event_label: 'Modal Opened'
        });
      });
    }
    
    // Track successful booking
    modal.addEventListener('abc_booking_success', function(e) {
      gtag('event', 'booking_completed', {
        event_category: 'Booking',
        event_label: 'Booking Completed',
        value: e.detail.slotMinutes
      });
    });
  }
});
```

### Add Custom Fields

```javascript
// Add field to form
document.addEventListener('DOMContentLoaded', function() {
  const form = document.querySelector('#abc-booking-modal .abc-form');
  
  if (form) {
    const customField = document.createElement('div');
    customField.className = 'abc-field';
    customField.innerHTML = `
      <label for="abc-company">
        Company Name
      </label>
      <input 
        type="text" 
        id="abc-company" 
        name="company"
        autocomplete="organization"
      >
    `;
    
    // Insert before submit button
    const actions = form.querySelector('.abc-actions');
    form.insertBefore(customField, actions);
  }
});
```

---

## PHP Hooks & Filters

### Actions (do_action)

#### Before Booking Save

```php
add_action('abc_before_booking_save', function($data) {
  // Log booking attempt
  error_log('Booking attempt: ' . print_r($data, true));
  
  // Send notification to Slack, Discord, etc.
  wp_remote_post('https://hooks.slack.com/...', [
    'body' => json_encode([
      'text' => 'New booking: ' . $data['name']
    ])
  ]);
});
```

#### After Booking Save

```php
add_action('abc_after_booking_save', function($booking_id, $data) {
  // Add to CRM
  add_to_crm($data['name'], $data['email']);
  
  // Create Google Calendar event
  create_google_calendar_event($data);
  
  // Update analytics
  update_booking_stats();
}, 10, 2);
```

#### Before Email Send

```php
add_action('abc_before_email_send', function($type, $recipient, $data) {
  // Log email
  error_log("Sending {$type} email to {$recipient}");
  
  // Track with external service
  track_email_send($type, $recipient);
}, 10, 3);
```

---

### Filters (apply_filters)

#### Modify Booking Data

```php
add_filter('abc_booking_data', function($data) {
  // Add custom fields
  $data['source'] = 'website';
  $data['utm_source'] = $_GET['utm_source'] ?? '';
  
  // Sanitize/validate
  $data['notes'] = wp_kses_post($data['notes']);
  
  return $data;
});
```

#### Customize Email Subject

```php
add_filter('abc_email_subject', function($subject, $type) {
  if ($type === 'confirmation') {
    return '🎉 Your consultation is confirmed!';
  }
  
  if ($type === 'notification') {
    return '📅 New booking received';
  }
  
  return $subject;
}, 10, 2);
```

#### Modify Available Slots

```php
add_filter('abc_available_slots', function($slots, $date) {
  // Remove slots based on custom logic
  // For example, limit bookings per day
  $bookings_today = count_bookings_for_date($date);
  
  if ($bookings_today >= 5) {
    return []; // No more slots available
  }
  
  // Or modify specific slots
  foreach ($slots as $key => $slot) {
    if ($slot['hour'] === 12 && date('w', strtotime($date)) === 1) {
      // Remove Monday noon slots
      unset($slots[$key]);
    }
  }
  
  return array_values($slots);
}, 10, 2);
```

#### Custom Validation

```php
add_filter('abc_validate_booking', function($errors, $data) {
  // Require company name
  if (empty($data['company'])) {
    $errors[] = 'Company name is required';
  }
  
  // Check against blacklist
  $blocked_emails = ['spam@example.com', 'test@test.com'];
  if (in_array($data['email'], $blocked_emails)) {
    $errors[] = 'This email address is not allowed';
  }
  
  // Check minimum advance booking time
  $booking_time = strtotime($data['date'] . ' ' . $data['time']);
  $min_advance = 24 * 3600; // 24 hours
  
  if ($booking_time < time() + $min_advance) {
    $errors[] = 'Please book at least 24 hours in advance';
  }
  
  return $errors;
}, 10, 2);
```

#### Modify Timezone List

```php
add_filter('abc_timezone_list', function($timezones) {
  // Only show specific timezones
  $allowed = [
    'America/New_York',
    'America/Chicago',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Paris'
  ];
  
  return array_intersect($timezones, $allowed);
});
```

---

## Database Structure

### Bookings Table

Plugin creates `wp_abc_bookings` table:

```sql
CREATE TABLE wp_abc_bookings (
  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  ms BIGINT(20) NOT NULL,              -- Timestamp in milliseconds
  name VARCHAR(255) NOT NULL,           -- Customer name
  email VARCHAR(255) NOT NULL,          -- Customer email
  website VARCHAR(255),                 -- Optional website
  notes TEXT,                           -- Discussion details
  client_tz VARCHAR(100),               -- Customer timezone
  meet VARCHAR(255),                    -- Meeting link
  created_at DATETIME NOT NULL,         -- Booking created time
  PRIMARY KEY (id),
  KEY ms (ms),
  KEY email (email),
  KEY created_at (created_at)
);
```

### Query Bookings

```php
global $wpdb;
$table = $wpdb->prefix . 'abc_bookings';

// Get all bookings
$bookings = $wpdb->get_results("SELECT * FROM $table ORDER BY ms DESC");

// Get bookings for specific date
$date = '2025-01-15';
$start_ms = strtotime($date . ' 00:00:00') * 1000;
$end_ms = strtotime($date . ' 23:59:59') * 1000;

$bookings = $wpdb->get_results($wpdb->prepare(
  "SELECT * FROM $table WHERE ms >= %d AND ms <= %d",
  $start_ms,
  $end_ms
));

// Get bookings by email
$email = 'customer@example.com';
$bookings = $wpdb->get_results($wpdb->prepare(
  "SELECT * FROM $table WHERE email = %s ORDER BY ms DESC",
  $email
));
```

### Add Custom Fields to Table

```php
// In your plugin activation hook
function my_plugin_activation() {
  global $wpdb;
  $table = $wpdb->prefix . 'abc_bookings';
  
  // Check if column exists
  $column = $wpdb->get_results("SHOW COLUMNS FROM $table LIKE 'company'");
  
  if (empty($column)) {
    $wpdb->query("ALTER TABLE $table ADD company VARCHAR(255) AFTER email");
  }
}
register_activation_hook(__FILE__, 'my_plugin_activation');

// Save custom field
add_filter('abc_booking_data', function($data) {
  $data['company'] = sanitize_text_field($_POST['company'] ?? '');
  return $data;
});
```

---

## Email Templates

### Customize Confirmation Email

```php
add_filter('abc_email_confirmation_body', function($body, $data) {
  // Create custom HTML email
  $custom_body = '
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px; text-align: center;">
        <h1 style="color: white; margin: 0;">Booking Confirmed! 🎉</h1>
      </div>
      
      <div style="padding: 40px; background: #f9f9f9;">
        <p>Hi ' . esc_html($data['name']) . ',</p>
        
        <p>Your consultation is confirmed for:</p>
        
        <div style="background: white; padding: 20px; border-left: 4px solid #667eea; margin: 20px 0;">
          <p style="margin: 0;"><strong>Date:</strong> ' . date('l, F j, Y', $data['timestamp']) . '</p>
          <p style="margin: 10px 0 0 0;"><strong>Time:</strong> ' . date('g:i A', $data['timestamp']) . '</p>
        </div>
        
        <p>
          <a href="' . esc_url($data['meet_link']) . '" 
             style="background: #667eea; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
            Join Meeting
          </a>
        </p>
        
        <p style="color: #666; font-size: 14px;">
          Need to reschedule? Reply to this email.
        </p>
      </div>
      
      <div style="padding: 20px; text-align: center; color: #999; font-size: 12px;">
        <p>© ' . date('Y') . ' ' . get_bloginfo('name') . '</p>
      </div>
    </div>
  ';
  
  return $custom_body;
}, 10, 2);
```

### Add Attachment to Email

```php
add_filter('abc_email_attachments', function($attachments, $type, $data) {
  // Add PDF brochure to confirmation email
  if ($type === 'confirmation') {
    $attachments[] = WP_CONTENT_DIR . '/uploads/consultation-guide.pdf';
  }
  
  return $attachments;
}, 10, 3);
```

---

## Translation

### Make Plugin Translatable

Plugin is already translation-ready with domain `'abc'`.

### Create Translation Files

1. **Install Loco Translate Plugin**
   - WordPress Admin → Plugins → Add New
   - Search "Loco Translate"
   - Install and Activate

2. **Create Translation**
   - Go to Loco Translate → Plugins
   - Select "Accessible Booking Calendar"
   - Click "New language"
   - Choose language (e.g., Spanish)
   - Start translating

3. **Manual Translation**
   ```bash
   # Generate POT file
   wp i18n make-pot . languages/accessible-booking-calendar.pot
   
   # Create PO file for Spanish
   msginit --input=languages/accessible-booking-calendar.pot \
           --output=languages/accessible-booking-calendar-es_ES.po \
           --locale=es_ES
   
   # Edit PO file with Poedit or text editor
   # Compile to MO file
   msgfmt languages/accessible-booking-calendar-es_ES.po \
          -o languages/accessible-booking-calendar-es_ES.mo
   ```

### Translate in Code

```php
// In your plugin
add_filter('abc_translate_string', function($text, $context) {
  if ($context === 'modal_title') {
    return __('Book a consultation', 'your-text-domain');
  }
  return $text;
}, 10, 2);
```

---

## Common Customizations

### 1. Change Slot Duration Based on Service

```php
add_filter('abc_slot_duration', function($minutes, $date, $time) {
  // Longer slots on Mondays
  if (date('w', strtotime($date)) === 1) {
    return 60; // 60-minute slots on Mondays
  }
  
  return $minutes;
}, 10, 3);
```

### 2. Add Booking Confirmation Step

```php
// Prevent auto-confirmation
add_filter('abc_auto_confirm', '__return_false');

// Add manual approval process
add_action('abc_after_booking_save', function($id, $data) {
  // Send to admin for approval
  $admin_email = get_option('admin_email');
  $approval_link = admin_url('admin.php?page=abc-bookings&action=approve&id=' . $id);
  
  wp_mail(
    $admin_email,
    'New booking requires approval',
    "Click to approve: $approval_link"
  );
}, 10, 2);
```

### 3. Integrate with Payment Gateway

```php
add_action('abc_before_booking_save', function($data) {
  // Redirect to payment page
  $payment_url = 'https://yoursite.com/payment?booking=' . base64_encode(json_encode($data));
  wp_redirect($payment_url);
  exit;
});

// After payment, complete booking
add_action('payment_completed', function($payment_data) {
  $booking_data = json_decode(base64_decode($payment_data['booking']), true);
  
  // Save booking
  do_action('abc_complete_booking', $booking_data);
});
```

### 4. Sync with Google Calendar

```php
add_action('abc_after_booking_save', function($id, $data) {
  require_once 'vendor/autoload.php';
  
  $client = new Google_Client();
  $client->setAuthConfig('credentials.json');
  $client->addScope(Google_Service_Calendar::CALENDAR);
  
  $service = new Google_Service_Calendar($client);
  
  $event = new Google_Service_Calendar_Event([
    'summary' => 'Consultation with ' . $data['name'],
    'description' => $data['notes'],
    'start' => [
      'dateTime' => date('c', $data['timestamp']),
      'timeZone' => $data['timezone'],
    ],
    'end' => [
      'dateTime' => date('c', $data['timestamp'] + ($data['duration'] * 60)),
      'timeZone' => $data['timezone'],
    ],
    'attendees' => [
      ['email' => $data['email']]
    ],
  ]);
  
  $service->events->insert('primary', $event);
}, 10, 2);
```

### 5. Add SMS Notifications (Twilio)

```php
add_action('abc_after_booking_save', function($id, $data) {
  // Send SMS via Twilio
  $twilio_sid = 'your_sid';
  $twilio_token = 'your_token';
  $twilio_number = '+1234567890';
  
  $client = new Twilio\Rest\Client($twilio_sid, $twilio_token);
  
  if (!empty($data['phone'])) {
    $message = $client->messages->create(
      $data['phone'],
      [
        'from' => $twilio_number,
        'body' => 'Your consultation is confirmed for ' . date('M j, Y g:i A', $data['timestamp'])
      ]
    );
  }
}, 10, 2);
```

### 6. Custom Booking Button

```php
// Add custom button to header
add_action('wp_head', function() {
  if (is_front_page()) {
    echo '<button onclick="document.querySelector(\'.abc-booking-open\').click()" 
                  class="custom-book-button">
            Schedule Free Consultation
          </button>';
  }
});
```

---

## Testing Your Customizations

### 1. Test Accessibility
```bash
# After any customization, verify:
- Keyboard navigation still works
- Screen reader announces correctly
- Focus indicators visible
- Color contrast maintained
```

### 2. Test Cross-Browser
```bash
# Test in:
- Chrome
- Firefox  
- Safari
- Edge
```

### 3. Test Responsiveness
```bash
# Test at breakpoints:
- 320px (mobile)
- 768px (tablet)
- 1024px (desktop)
- 1440px (large desktop)
```

---

## Support

For customization help:
- [GitHub Discussions](https://github.com/yourusername/accessible-booking-calendar/discussions)
- [Documentation](docs/README.md)
- [Examples Repository](https://github.com/yourusername/abc-examples)

---

**Happy Customizing! 🎨**