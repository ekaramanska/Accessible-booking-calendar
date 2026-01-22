<?php

/**
 * Plugin Name: Accessible Booking Calendar
 * Description: Accessible booking modal with calendar, form, and smooth AJAX handling. Designed to be usable by everyone, including screen reader users.
 * Version:     1.1.0
 * Author:      AccessInFocus
 * Author URI:  https://github.com/ekaramanska/accessible-booking-calendar
 * Text Domain: abc
 * License:     GPL v2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 */

if (!defined('ABSPATH')) exit;

/* ============================================================================
 * CONFIGURATION HELPERS
 * All settings are managed via WordPress admin (Settings → Booking Settings)
 * ==========================================================================*/

// Helper functions to get configuration values from settings
if (!function_exists('abc_get_timezone')) {
  function abc_get_timezone() {
    $s = abc_get_settings();
    return $s['timezone'] ?: 'UTC';
  }
}

if (!function_exists('abc_get_event_title')) {
  function abc_get_event_title() {
    $s = abc_get_settings();
    return $s['eventTitle'] ?: 'Consultation';
  }
}

if (!function_exists('abc_get_business_name')) {
  function abc_get_business_name() {
    $s = abc_get_settings();
    return $s['businessName'] ?: get_bloginfo('name');
  }
}

if (!function_exists('abc_get_contact_email')) {
  function abc_get_contact_email() {
    $s = abc_get_settings();
    return $s['contactEmail'] ?: get_option('admin_email');
  }
}

/* ============================================================================
 * SETTINGS HELPERS (single source of truth)
 * ==========================================================================*/

function abc_get_legal_url( $type = 'privacy' ) {
    $s = abc_get_settings();
    
    // Polylang-aware check
    if ( function_exists( 'pll_current_language' ) ) {
        $lang = pll_current_language( 'slug' ); // e.g. 'en', 'bg'

        if ( $lang !== 'en' ) {
            return $type === 'privacy' ? esc_url( $s['privacyUrlLocal'] ) : esc_url( $s['termsUrlLocal'] );
        }
    }

    // Fallback: always EN
    return $type === 'privacy' ? esc_url( $s['privacyUrlEn'] ) : esc_url( $s['termsUrlEn'] );
}

if (!function_exists('abc_defaults')) {
  function abc_defaults() {
    return [
      // Booking hours
      'dayStart'            => '09:00',
      'dayEnd'              => '18:00',
      'slotMinutes'         => 30,
      'timezone'            => function_exists('wp_timezone_string') ? wp_timezone_string() : (get_option('timezone_string') ?: 'UTC'),
      
      // Manual blocks
      'manualDisabled'      => [],   // YYYY-MM-DD (whole day)
      'manualDisabledTimes' => [],   // "YYYY-MM-DD HH:MM" or "YYYY-MM-DD HH:MM-HH:MM"
      'blackoutRecurring'   => [],   // e.g. "sat" or "mon 13:00-17:00"
      
      // Meeting settings
      'meetLink'            => 'https://meet.google.com/your-meeting-room',
      'eventTitle'          => 'Consultation',
      
      // Email settings
      'fromName'            => get_bloginfo('name'),
      'fromEmail'           => get_option('admin_email'),
      
      // Business information
      'businessName'        => get_bloginfo('name'),
      'ownerName'           => '',
      'websiteUrl'          => home_url(),
      'contactEmail'        => get_option('admin_email'),
      'phoneNumber'         => '',
      
      // Legal URLs
      'privacyUrlEn'        => home_url('/privacy-policy'),
      'privacyUrlLocal'     => home_url('/privacy-policy'),
      'termsUrlEn'          => home_url('/terms'),
      'termsUrlLocal'       => home_url('/terms'),
      
      // Availability rules
      'blockWeekends'       => false,  // Block Saturdays and Sundays
      'blockToday'          => false,  // Block same-day bookings
      
      // Appearance settings (safe for accessibility)
      'primaryColor'        => '#2F3A4A',
      'primaryColorDark'    => '#4A5A6F',
      'accentColor'         => '#C4B5FD',
      'accentColorDark'     => '#D8CCFF',
      'buttonShape'         => 'rounded', // 'square', 'slightly', 'rounded', 'very'
      'modalTitle'          => 'Book a consultation',
    ];
  }
}

if (!function_exists('abc_get_settings')) {
  function abc_get_settings() {
    $opt = get_option('abc_booking_settings', []);
    if (!is_array($opt)) $opt = [];
    $s = array_merge(abc_defaults(), $opt);

    // normalize arrays (trim, unique)
    foreach (['manualDisabled','manualDisabledTimes','blackoutRecurring'] as $k) {
      $arr = isset($s[$k]) ? (array)$s[$k] : [];
      $clean = [];
      foreach ($arr as $v) {
        $v = trim((string)$v);
        if ($v !== '') $clean[$v] = true;
      }
      $s[$k] = array_keys($clean);
    }

    // clamp slot minutes
    $m = isset($s['slotMinutes']) ? (int)$s['slotMinutes'] : 30;
    $s['slotMinutes'] = max(10, min(180, $m));

    // validate HH:MM for start/end
    foreach (['dayStart','dayEnd'] as $t) {
      $val = isset($s[$t]) ? (string)$s[$t] : '';
      if (!preg_match('/^\d{2}:\d{2}$/', $val)) {
        $s[$t] = ($t === 'dayStart') ? '09:00' : '18:00';
      }
    }

    // sanitize URLs and text fields
    $s['meetLink']       = esc_url_raw(trim((string)($s['meetLink'] ?? ''))) ?: 'https://meet.google.com/your-meeting-room';
    $s['fromName']       = sanitize_text_field((string)($s['fromName'] ?? get_bloginfo('name')));
    $s['fromEmail']      = sanitize_email((string)($s['fromEmail'] ?? '')) ?: get_option('admin_email');
    $s['businessName']   = sanitize_text_field((string)($s['businessName'] ?? get_bloginfo('name')));
    $s['ownerName']      = sanitize_text_field((string)($s['ownerName'] ?? ''));
    $s['websiteUrl']     = esc_url_raw((string)($s['websiteUrl'] ?? home_url()));
    $s['contactEmail']   = sanitize_email((string)($s['contactEmail'] ?? '')) ?: get_option('admin_email');
    $s['phoneNumber']    = sanitize_text_field((string)($s['phoneNumber'] ?? ''));
    $s['eventTitle']     = sanitize_text_field((string)($s['eventTitle'] ?? 'Consultation'));
    $s['timezone']       = sanitize_text_field((string)($s['timezone'] ?? 'UTC'));
    
    // Legal URLs
    $s['privacyUrlEn']   = esc_url_raw((string)($s['privacyUrlEn'] ?? home_url('/privacy-policy')));
    $s['privacyUrlLocal']= esc_url_raw((string)($s['privacyUrlLocal'] ?? home_url('/privacy-policy')));
    $s['termsUrlEn']     = esc_url_raw((string)($s['termsUrlEn'] ?? home_url('/terms')));
    $s['termsUrlLocal']  = esc_url_raw((string)($s['termsUrlLocal'] ?? home_url('/terms')));
    
    // Availability rules
    $s['blockWeekends'] = !empty($s['blockWeekends']);
    $s['blockToday']    = !empty($s['blockToday']);
    
    // Appearance settings
    $s['primaryColor']    = sanitize_hex_color((string)($s['primaryColor'] ?? '#2F3A4A')) ?: '#2F3A4A';
    $s['primaryColorDark']= sanitize_hex_color((string)($s['primaryColorDark'] ?? '#4A5A6F')) ?: '#4A5A6F';
    $s['accentColor']     = sanitize_hex_color((string)($s['accentColor'] ?? '#C4B5FD')) ?: '#C4B5FD';
    $s['accentColorDark'] = sanitize_hex_color((string)($s['accentColorDark'] ?? '#D8CCFF')) ?: '#D8CCFF';
    $s['buttonShape']     = in_array($s['buttonShape'] ?? '', ['square', 'slightly', 'rounded', 'very'], true) ? $s['buttonShape'] : 'rounded';
    // Limit modal title to 100 characters to prevent layout breaks
    $title = sanitize_text_field((string)($s['modalTitle'] ?? 'Book a consultation'));
    $s['modalTitle'] = mb_substr($title, 0, 100);

    return $s;
  }
}

if (!function_exists('abc_sanitize_settings')) {
  function abc_sanitize_settings($input) {
    $out = abc_defaults();

    // times
    $out['dayStart'] = (isset($input['dayStart']) && preg_match('/^\d{2}:\d{2}$/', (string)$input['dayStart']))
      ? (string)$input['dayStart'] : $out['dayStart'];
    $out['dayEnd']   = (isset($input['dayEnd'])   && preg_match('/^\d{2}:\d{2}$/', (string)$input['dayEnd']))
      ? (string)$input['dayEnd']   : $out['dayEnd'];

    // slot minutes
    $mins = isset($input['slotMinutes']) ? (int)$input['slotMinutes'] : $out['slotMinutes'];
    $out['slotMinutes'] = max(10, min(180, $mins));
    
    // timezone
    $out['timezone'] = isset($input['timezone']) ? sanitize_text_field($input['timezone']) : $out['timezone'];

    // helper: normalize textarea or array to unique list
    $to_list = function($val) {
      $arr = is_array($val) ? $val : preg_split('/\R+/', (string)$val);
      $clean = [];
      foreach ((array)$arr as $v) {
        $v = trim((string)$v);
        if ($v !== '') $clean[$v] = true;
      }
      return array_keys($clean);
    };

    // manual blocks
    $out['manualDisabled']      = isset($input['manualDisabled'])      ? $to_list($input['manualDisabled'])      : [];
    $out['manualDisabledTimes'] = isset($input['manualDisabledTimes']) ? $to_list($input['manualDisabledTimes']) : [];
    $out['blackoutRecurring']   = isset($input['blackoutRecurring'])   ? $to_list($input['blackoutRecurring'])   : [];

    // meeting settings
    $out['meetLink']   = isset($input['meetLink'])  ? esc_url_raw(trim((string)$input['meetLink'])) : $out['meetLink'];
    $out['eventTitle'] = isset($input['eventTitle']) ? sanitize_text_field($input['eventTitle']) : $out['eventTitle'];
    
    // email settings
    $out['fromName']  = isset($input['fromName'])  ? sanitize_text_field($input['fromName']) : $out['fromName'];
    $out['fromEmail'] = isset($input['fromEmail']) ? sanitize_email($input['fromEmail']) : $out['fromEmail'];
    if (!$out['fromEmail']) $out['fromEmail'] = get_option('admin_email');
    
    // business information
    $out['businessName']  = isset($input['businessName'])  ? sanitize_text_field($input['businessName'])  : $out['businessName'];
    $out['ownerName']     = isset($input['ownerName'])     ? sanitize_text_field($input['ownerName'])     : $out['ownerName'];
    $out['websiteUrl']    = isset($input['websiteUrl'])    ? esc_url_raw($input['websiteUrl'])            : $out['websiteUrl'];
    $out['contactEmail']  = isset($input['contactEmail'])  ? sanitize_email($input['contactEmail'])       : $out['contactEmail'];
    $out['phoneNumber']   = isset($input['phoneNumber'])   ? sanitize_text_field($input['phoneNumber'])   : $out['phoneNumber'];
    
    // legal URLs
    $out['privacyUrlEn']   = isset($input['privacyUrlEn'])   ? esc_url_raw($input['privacyUrlEn'])   : $out['privacyUrlEn'];
    $out['privacyUrlLocal']= isset($input['privacyUrlLocal'])? esc_url_raw($input['privacyUrlLocal']): $out['privacyUrlLocal'];
    $out['termsUrlEn']     = isset($input['termsUrlEn'])     ? esc_url_raw($input['termsUrlEn'])     : $out['termsUrlEn'];
    $out['termsUrlLocal']  = isset($input['termsUrlLocal'])  ? esc_url_raw($input['termsUrlLocal'])  : $out['termsUrlLocal'];
    
    // availability rules
    $out['blockWeekends'] = !empty($input['blockWeekends']);
    $out['blockToday']    = !empty($input['blockToday']);
    
    // appearance settings
    $out['primaryColor']    = isset($input['primaryColor'])    ? sanitize_hex_color($input['primaryColor'])    : $out['primaryColor'];
    if (!$out['primaryColor']) $out['primaryColor'] = '#2F3A4A';
    
    $out['primaryColorDark']= isset($input['primaryColorDark'])? sanitize_hex_color($input['primaryColorDark']): $out['primaryColorDark'];
    if (!$out['primaryColorDark']) $out['primaryColorDark'] = '#4A5A6F';
    
    $out['accentColor']     = isset($input['accentColor'])     ? sanitize_hex_color($input['accentColor'])     : $out['accentColor'];
    if (!$out['accentColor']) $out['accentColor'] = '#C4B5FD';
    
    $out['accentColorDark'] = isset($input['accentColorDark']) ? sanitize_hex_color($input['accentColorDark']) : $out['accentColorDark'];
    if (!$out['accentColorDark']) $out['accentColorDark'] = '#D8CCFF';
    
    $out['buttonShape'] = isset($input['buttonShape']) && in_array($input['buttonShape'], ['square', 'slightly', 'rounded', 'very'], true)
      ? $input['buttonShape']
      : $out['buttonShape'];
    
    // Modal title with 100 character limit
    if (isset($input['modalTitle'])) {
      $title = sanitize_text_field($input['modalTitle']);
      $out['modalTitle'] = mb_substr($title, 0, 100);
    }
    
    return $out;
  }
}

if (!function_exists('abc_get_meet_link')) {
  function abc_get_meet_link() {
    $s = abc_get_settings();
    $url = trim((string)($s['meetLink'] ?? ''));
    return $url ?: ABC_DEFAULT_MEET_LINK;
  }
}

// Register settings with sanitizer
add_action('admin_init', function () {
  register_setting('abc_booking', 'abc_booking_settings', [
    'type'              => 'array',
    'sanitize_callback' => 'abc_sanitize_settings',
    'default'           => abc_defaults(),
  ]);
});

// Enqueue color picker on settings page
add_action('admin_enqueue_scripts', function($hook) {
  if ($hook === 'settings_page_abc-booking-settings') {
    wp_enqueue_style('wp-color-picker');
    wp_enqueue_script('wp-color-picker');
  }
});

/* ============================================================================
 * BLOCK LOGIC (server-side)
 * ==========================================================================*/
if (!function_exists('abc_time_to_min')) {
  function abc_time_to_min($hhmm) { // 'HH:MM' -> minutes since 00:00
    if (!preg_match('/^(\d{2}):(\d{2})$/', $hhmm, $m)) return null;
    return (int)$m[1]*60 + (int)$m[2];
  }
}

if (!function_exists('abc_is_blocked_slot')) {
  /**
   * $dt     DateTime in SITE timezone (start of the requested slot)
   * $s      settings (abc_get_settings())
   * return  bool (true if slot should be rejected)
   */

  function abc_is_blocked_slot(DateTime $dt, array $s) : bool {
    $siteDate = $dt->format('Y-m-d');
    $siteTime = $dt->format('H:i');
    $dow      = strtolower($dt->format('D')); // mon,tue,wed,thu,fri,sat,sun

    // 1) Whole-day manual blocks
    if (in_array($siteDate, (array)$s['manualDisabled'], true)) return true;

    // 2) Manual blocks for a specific date (single time or range)
    foreach ((array)$s['manualDisabledTimes'] as $line) {
      $line = trim((string)$line);
      if ($line === '') continue;
      // "YYYY-MM-DD HH:MM" exact
      if (preg_match('/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})$/', $line, $m)) {
        if ($m[1] === $siteDate && $m[2] === $siteTime) return true;
        continue;
      }

      // "YYYY-MM-DD HH:MM-HH:MM" range
      if (preg_match('/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})-(\d{2}:\d{2})$/', $line, $m)) {
        if ($m[1] !== $siteDate) continue;
        $startMin = abc_time_to_min($m[2]);
        $endMin   = abc_time_to_min($m[3]);
        $tMin     = abc_time_to_min($siteTime);
        if ($startMin !== null && $endMin !== null && $tMin !== null && $tMin >= $startMin && $tMin < $endMin) return true;
      }
    }

    // 3) Weekly recurring blocks: "sat" OR "mon 13:00-17:00"
    foreach ((array)$s['blackoutRecurring'] as $rule) {
      $rule = trim(strtolower((string)$rule));
      if ($rule === '') continue;

      // whole day: "sat"
      if (preg_match('/^(mon|tue|wed|thu|fri|sat|sun)$/', $rule, $m)) {
        if ($m[1] === $dow) return true;
        continue;
      }

      // with time: "mon 13:00-17:00"
      if (preg_match('/^(mon|tue|wed|thu|fri|sat|sun)\s+(\d{2}:\d{2})-(\d{2}:\d{2})$/', $rule, $m)) {
        if ($m[1] !== $dow) continue;
        $startMin = abc_time_to_min($m[2]);
        $endMin   = abc_time_to_min($m[3]);
        $tMin     = abc_time_to_min($siteTime);
        if ($startMin !== null && $endMin !== null && $tMin !== null && $tMin >= $startMin && $tMin < $endMin) return true;
      }
    }

    return false;
  }
}

/* ============================================================================
 * ADMIN MENUS
 * ==========================================================================*/

add_action('admin_menu', function () {
  // Settings page only
  add_options_page(
    __('Booking Settings','abc'),
    __('Booking Settings','abc'),
    'manage_options',
    'abc-booking-settings',
    'abc_render_settings_page'
  );
});

// Handle "Delete all booking requests" action on the settings screen
add_action('admin_post_abc_delete_all_records', 'abc_handle_delete_all_records');

function abc_handle_delete_all_records() {
  if (!current_user_can('manage_options')) {
    wp_die( esc_html__('You do not have permission to do this.', 'abc') );
  }

  check_admin_referer('abc_delete_all_records');

  // Remove all stored booking records
  delete_option('abc_booking_records');

  // Redirect back to the settings page with a success flag
  $url = add_query_arg(
    array(
      'page'         => 'abc-booking-settings',
      'abc_deleted' => 1,
    ),
    admin_url('options-general.php')
  );

  wp_safe_redirect($url);
  exit;
}

/* ============================================================================
 * SETTINGS PAGE (includes manual blocks + meet + sender)
 * ==========================================================================*/

if (!function_exists('abc_render_settings_page')) {
function abc_render_settings_page() {

    if (!current_user_can('manage_options')) return;

    // Show a notice after deleting all stored booking requests
    if ( isset($_GET['abc_deleted']) && (int) $_GET['abc_deleted'] === 1 ) {
      echo '<div class="notice notice-success is-dismissible"><p>';
      esc_html_e('All stored booking requests have been deleted.', 'abc');
      echo '</p></div>';
    }

    $s = abc_get_settings(); ?>
    <div class="wrap">
      <h1><?php esc_html_e('Booking Settings','abc'); ?></h1>
      <form method="post" action="options.php">
        <?php settings_fields('abc_booking'); ?>
        <table class="form-table" role="presentation">
          <tbody>
            <!-- Booking Hours -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Booking Hours','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_dayStart"><?php esc_html_e('Day start','abc'); ?></label></th>
              <td>
                <input id="abc_dayStart" name="abc_booking_settings[dayStart]" type="text" class="regular-text" value="<?php echo esc_attr($s['dayStart']); ?>" placeholder="09:00">
                <p class="description"><?php esc_html_e('Format HH:MM (24h).','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_dayEnd"><?php esc_html_e('Day end','abc'); ?></label></th>
              <td>
                <input id="abc_dayEnd" name="abc_booking_settings[dayEnd]" type="text" class="regular-text" value="<?php echo esc_attr($s['dayEnd']); ?>" placeholder="18:00">
              </td>
            </tr>
            <tr>
              <th><label for="abc_slotMinutes"><?php esc_html_e('Slot length (minutes)','abc'); ?></label></th>
              <td>
                <input id="abc_slotMinutes" name="abc_booking_settings[slotMinutes]" type="number" min="10" max="180" step="5" value="<?php echo esc_attr((int)$s['slotMinutes']); ?>">
              </td>
            </tr>
            <tr>
              <th><label for="abc_timezone"><?php esc_html_e('Timezone','abc'); ?></label></th>
              <td>
                <select id="abc_timezone" name="abc_booking_settings[timezone]" class="regular-text">
                  <?php
                  $timezones = timezone_identifiers_list();
                  $current_tz = $s['timezone'];
                  foreach ($timezones as $tz) {
                    printf(
                      '<option value="%s"%s>%s</option>',
                      esc_attr($tz),
                      selected($current_tz, $tz, false),
                      esc_html($tz)
                    );
                  }
                  ?>
                </select>
                <p class="description"><?php esc_html_e('Your business timezone. All booking times will be displayed in this timezone. Customer\'s local time will also be shown for reference.','abc'); ?></p>
              </td>
            </tr>

            <!-- Manual blocks -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Blocked Dates & Times','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_manualDisabled"><?php esc_html_e('Manually blocked dates','abc'); ?></label></th>
              <td>
                <textarea id="abc_manualDisabled" name="abc_booking_settings[manualDisabled]" rows="4" class="large-text" placeholder="2025-12-24&#10;2025-12-25"><?php echo esc_textarea(implode("\n", (array)$s['manualDisabled'])); ?></textarea>
                <p class="description"><?php esc_html_e('One ISO date per line (YYYY-MM-DD). Entire day is blocked.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_manualDisabledTimes"><?php esc_html_e('Manually blocked slots (by date)','abc'); ?></label></th>
              <td>
                <textarea id="abc_manualDisabledTimes" name="abc_booking_settings[manualDisabledTimes]" rows="5" class="large-text" placeholder="2025-12-31 13:00&#10;2025-12-31 14:00-16:00"><?php echo esc_textarea(implode("\n", (array)$s['manualDisabledTimes'])); ?></textarea>
                <p class="description"><?php esc_html_e('One entry per line. Use "YYYY-MM-DD HH:MM" for a single slot or "YYYY-MM-DD HH:MM-HH:MM" for a range.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_blackoutRecurring"><?php esc_html_e('Recurring weekly blocks','abc'); ?></label></th>
              <td>
                <textarea id="abc_blackoutRecurring" name="abc_booking_settings[blackoutRecurring]" rows="5" class="large-text" placeholder="sat&#10;sun&#10;mon 13:00-17:00"><?php echo esc_textarea(implode("\n", (array)$s['blackoutRecurring'])); ?></textarea>
                <p class="description"><?php esc_html_e('Examples: "sat" (whole day), "mon 13:00-17:00". Days: mon,tue,wed,thu,fri,sat,sun.','abc'); ?></p>
              </td>
            </tr>

            <!-- Availability Rules -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Availability Rules','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_blockWeekends"><?php esc_html_e('Block weekends','abc'); ?></label></th>
              <td>
                <label>
                  <input id="abc_blockWeekends" name="abc_booking_settings[blockWeekends]" type="checkbox" value="1" <?php checked($s['blockWeekends'], true); ?>>
                  <?php esc_html_e('Disable Saturdays and Sundays from booking','abc'); ?>
                </label>
                <p class="description"><?php esc_html_e('When enabled, all Saturdays and Sundays will be unavailable for booking.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_blockToday"><?php esc_html_e('Block same-day bookings','abc'); ?></label></th>
              <td>
                <label>
                  <input id="abc_blockToday" name="abc_booking_settings[blockToday]" type="checkbox" value="1" <?php checked($s['blockToday'], true); ?>>
                  <?php esc_html_e('Disable bookings for today','abc'); ?>
                </label>
                <p class="description"><?php esc_html_e('When enabled, customers cannot book slots for the current date.','abc'); ?></p>
              </td>
            </tr>

            <!-- Meeting Settings -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Meeting Settings','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_meetLink"><?php esc_html_e('Meeting link','abc'); ?></label></th>
              <td>
                <input id="abc_meetLink" name="abc_booking_settings[meetLink]" type="url" class="regular-text" value="<?php echo esc_attr($s['meetLink']); ?>">
                <p class="description"><?php esc_html_e('Google Meet, Zoom, or other meeting link used in confirmation emails and calendar invites.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_eventTitle"><?php esc_html_e('Calendar event title','abc'); ?></label></th>
              <td>
                <input id="abc_eventTitle" name="abc_booking_settings[eventTitle]" type="text" class="regular-text" value="<?php echo esc_attr($s['eventTitle']); ?>">
                <p class="description"><?php esc_html_e('Title shown in calendar invites (e.g., "Consultation", "Meeting").','abc'); ?></p>
              </td>
            </tr>

            <!-- Email Settings -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Email Settings','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_fromName"><?php esc_html_e('Sender name','abc'); ?></label></th>
              <td>
                <input id="abc_fromName" name="abc_booking_settings[fromName]" type="text" class="regular-text" value="<?php echo esc_attr($s['fromName']); ?>">
                <p class="description"><?php esc_html_e('Shown in the email "From" header.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_fromEmail"><?php esc_html_e('Sender email','abc'); ?></label></th>
              <td>
                <input id="abc_fromEmail" name="abc_booking_settings[fromEmail]" type="email" class="regular-text" value="<?php echo esc_attr($s['fromEmail']); ?>">
                <p class="description"><?php esc_html_e('Use an address on your domain for best deliverability (SPF/DKIM).','abc'); ?></p>
              </td>
            </tr>

            <!-- Business Information -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Business Information','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_businessName"><?php esc_html_e('Business name','abc'); ?></label></th>
              <td>
                <input id="abc_businessName" name="abc_booking_settings[businessName]" type="text" class="regular-text" value="<?php echo esc_attr($s['businessName']); ?>">
                <p class="description"><?php esc_html_e('Your business or brand name.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_ownerName"><?php esc_html_e('Owner name','abc'); ?></label></th>
              <td>
                <input id="abc_ownerName" name="abc_booking_settings[ownerName]" type="text" class="regular-text" value="<?php echo esc_attr($s['ownerName']); ?>">
                <p class="description"><?php esc_html_e('Your full name (used in email signatures).','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_websiteUrl"><?php esc_html_e('Website URL','abc'); ?></label></th>
              <td>
                <input id="abc_websiteUrl" name="abc_booking_settings[websiteUrl]" type="url" class="regular-text" value="<?php echo esc_attr($s['websiteUrl']); ?>">
                <p class="description"><?php esc_html_e('Your website URL (used in email signatures).','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_contactEmail"><?php esc_html_e('Contact email','abc'); ?></label></th>
              <td>
                <input id="abc_contactEmail" name="abc_booking_settings[contactEmail]" type="email" class="regular-text" value="<?php echo esc_attr($s['contactEmail']); ?>">
                <p class="description"><?php esc_html_e('Contact email shown in email signatures.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_phoneNumber"><?php esc_html_e('Phone number','abc'); ?></label></th>
              <td>
                <input id="abc_phoneNumber" name="abc_booking_settings[phoneNumber]" type="text" class="regular-text" value="<?php echo esc_attr($s['phoneNumber']); ?>">
                <p class="description"><?php esc_html_e('Your contact phone number (used in email signatures).','abc'); ?></p>
              </td>
            </tr>

            <!-- Legal URLs -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Legal Pages','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_privacyUrlEn"><?php esc_html_e('Privacy Policy URL (English)','abc'); ?></label></th>
              <td>
                <input id="abc_privacyUrlEn" name="abc_booking_settings[privacyUrlEn]" type="url" class="large-text" value="<?php echo esc_attr($s['privacyUrlEn']); ?>">
              </td>
            </tr>
            <tr>
              <th><label for="abc_privacyUrlLocal"><?php esc_html_e('Privacy Policy URL (Local language)','abc'); ?></label></th>
              <td>
                <input id="abc_privacyUrlLocal" name="abc_booking_settings[privacyUrlLocal]" type="url" class="large-text" value="<?php echo esc_attr($s['privacyUrlLocal']); ?>">
                <p class="description"><?php esc_html_e('For multilingual sites. Leave same as English if not applicable.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_termsUrlEn"><?php esc_html_e('Terms URL (English)','abc'); ?></label></th>
              <td>
                <input id="abc_termsUrlEn" name="abc_booking_settings[termsUrlEn]" type="url" class="large-text" value="<?php echo esc_attr($s['termsUrlEn']); ?>">
              </td>
            </tr>
            <tr>
              <th><label for="abc_termsUrlLocal"><?php esc_html_e('Terms URL (Local language)','abc'); ?></label></th>
              <td>
                <input id="abc_termsUrlLocal" name="abc_booking_settings[termsUrlLocal]" type="url" class="large-text" value="<?php echo esc_attr($s['termsUrlLocal']); ?>">
                <p class="description"><?php esc_html_e('For multilingual sites. Leave same as English if not applicable.','abc'); ?></p>
              </td>
            </tr>

            <!-- Appearance Settings -->
            <tr>
              <th colspan="2"><h2><?php esc_html_e('Appearance','abc'); ?></h2></th>
            </tr>
            <tr>
              <th><label for="abc_modalTitle"><?php esc_html_e('Modal title','abc'); ?></label></th>
              <td>
                <input id="abc_modalTitle" name="abc_booking_settings[modalTitle]" type="text" class="large-text" value="<?php echo esc_attr($s['modalTitle']); ?>" maxlength="100">
                <p class="description"><?php esc_html_e('Title shown at the top of the booking modal. Maximum 100 characters.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_primaryColor"><?php esc_html_e('Primary brand color','abc'); ?></label></th>
              <td>
                <input id="abc_primaryColor" name="abc_booking_settings[primaryColor]" type="text" class="regular-text" value="<?php echo esc_attr($s['primaryColor']); ?>" data-default-color="#2F3A4A">
                <p class="description"><?php esc_html_e('Used for buttons, headings, and main branding elements. Ensure good contrast with white backgrounds (WCAG AA).','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_primaryColorDark"><?php esc_html_e('Primary color (dark mode)','abc'); ?></label></th>
              <td>
                <input id="abc_primaryColorDark" name="abc_booking_settings[primaryColorDark]" type="text" class="regular-text" value="<?php echo esc_attr($s['primaryColorDark']); ?>" data-default-color="#4A5A6F">
                <p class="description"><?php esc_html_e('Primary color for dark mode. Should be lighter than light mode for good contrast.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_accentColor"><?php esc_html_e('Accent color','abc'); ?></label></th>
              <td>
                <input id="abc_accentColor" name="abc_booking_settings[accentColor]" type="text" class="regular-text" value="<?php echo esc_attr($s['accentColor']); ?>" data-default-color="#C4B5FD">
                <p class="description"><?php esc_html_e('Used for focus indicators and highlights. Ensure good contrast with white backgrounds (WCAG AA).','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_accentColorDark"><?php esc_html_e('Accent color (dark mode)','abc'); ?></label></th>
              <td>
                <input id="abc_accentColorDark" name="abc_booking_settings[accentColorDark]" type="text" class="regular-text" value="<?php echo esc_attr($s['accentColorDark']); ?>" data-default-color="#D8CCFF">
                <p class="description"><?php esc_html_e('Accent color for dark mode. Ensure good contrast with dark backgrounds.','abc'); ?></p>
              </td>
            </tr>
            <tr>
              <th><label for="abc_buttonShape"><?php esc_html_e('Button style','abc'); ?></label></th>
              <td>
                <select id="abc_buttonShape" name="abc_booking_settings[buttonShape]" class="regular-text">
                  <option value="square" <?php selected($s['buttonShape'], 'square'); ?>><?php esc_html_e('Square (0px)','abc'); ?></option>
                  <option value="slightly" <?php selected($s['buttonShape'], 'slightly'); ?>><?php esc_html_e('Slightly Rounded (8px)','abc'); ?></option>
                  <option value="rounded" <?php selected($s['buttonShape'], 'rounded'); ?>><?php esc_html_e('Rounded (16px)','abc'); ?></option>
                  <option value="very" <?php selected($s['buttonShape'], 'very'); ?>><?php esc_html_e('Very Rounded (24px)','abc'); ?></option>
                </select>
                <p class="description"><?php esc_html_e('Border radius for buttons and inputs throughout the booking modal.','abc'); ?></p>
              </td>
            </tr>
          </tbody>

        </table>

        <?php submit_button(); ?>

      </form>

      <hr class="wp-header-end">

      <h2><?php esc_html_e('Booking requests storage','abc'); ?></h2>
      <p><?php esc_html_e('If your list of booking requests grows too large, you can clear all stored records from the database. This does not affect any emails already sent.','abc'); ?></p>

      <form method="post" action="<?php echo esc_url( admin_url('admin-post.php') ); ?>">
        <?php wp_nonce_field('abc_delete_all_records'); ?>
        <input type="hidden" name="action" value="abc_delete_all_records" />
        <?php
          submit_button(
            __('Delete all stored booking requests','abc'),
            'delete',
            'submit',
            false,
            array(
              'onclick' => "return confirm('" . esc_js( __('This will permanently delete all stored booking requests. Continue?','abc') ) . "');"
            )
          );
        ?>
      </form>

    </div>

    <script type="text/javascript">
    jQuery(document).ready(function($){
      // Initialize WordPress color picker
      $('#abc_primaryColor, #abc_primaryColorDark, #abc_accentColor, #abc_accentColorDark').wpColorPicker();
    });
    </script>

    <?php

  }

}

/* ============================================================================
 * BOOKING REQUESTS PAGE 
 * ==========================================================================*/

if (!function_exists('abc_render_requests_page')) {
  function abc_render_requests_page() {
    if (!current_user_can('manage_options')) return;

    $recs = get_option('abc_booking_records', []);
    if (!is_array($recs)) $recs = [];

    echo '<div class="wrap"><h1>' . esc_html__('Booking Requests','abc') . '</h1>';

    if (isset($_GET['msg'])) {
      $msg = sanitize_text_field((string)$_GET['msg']);
      if ($msg === 'approved') echo '<div class="updated"><p>' . esc_html__('Approved.', 'abc') . '</p></div>';
      if ($msg === 'declined') echo '<div class="updated"><p>' . esc_html__('Declined.', 'abc') . '</p></div>';
    }

    if (empty($recs)) {
      echo '<p>' . esc_html__('No pending requests.','abc') . '</p></div>';
      return;
    }

    echo '<table class="widefat striped"><thead><tr>';
    echo '<th>' . esc_html__('Time','abc') . '</th>';
    echo '<th>' . esc_html__('Name','abc') . '</th>';
    echo '<th>' . esc_html__('Email','abc') . '</th>';
    echo '<th>' . esc_html__('Notes','abc') . '</th>';
    echo '<th>' . esc_html__('Actions','abc') . '</th>';
    echo '</tr></thead><tbody>';

    foreach ($recs as $id => $r) {
$ts  = (int) floor(((int)($r['ms'] ?? 0)) / 1000);
$tzO = new DateTimeZone(abc_get_timezone()); // Use business timezone from settings
$when = (new DateTime('@'.$ts))->setTimezone($tzO)->format('Y-m-d H:i');
      echo '<tr>';
      echo '<td>' . esc_html($when) . '</td>';
      echo '<td>' . esc_html($r['name'] ?? '') . '</td>';
      echo '<td>' . esc_html($r['email'] ?? '') . '</td>';
      echo '<td>' . esc_html($r['notes'] ?? '') . '</td>';
      echo '<td>
        <a class="button" href="' . esc_url( wp_nonce_url( admin_url('admin-post.php?action=abc_approve&id='.urlencode((string)$id)), 'abc_change' ) ) . '">' . esc_html__('Approve','abc') . '</a>
        <a class="button button-secondary" href="' . esc_url( wp_nonce_url( admin_url('admin-post.php?action=abc_decline&id='.urlencode((string)$id)), 'abc_change' ) ) . '">' . esc_html__('Decline','abc') . '</a>
      </td>';
      echo '</tr>';
    }

    echo '</tbody></table></div>';
  }
}

/* ============================================================================
 * MAIL HEADERS + ICS BUILDER (defined once)
 * ==========================================================================*/

if (!function_exists('abc_mail_headers_html')) {
  function abc_mail_headers_html($args = []) {
    $s          = abc_get_settings();
    $fromEmail  = $s['fromEmail'] ?: get_option('admin_email');
    $fromName   = $s['fromName']  ?: get_bloginfo('name');
    $headers = [

      'Content-Type: text/html; charset=UTF-8',

      'From: ' . sprintf('%s <%s>', wp_specialchars_decode($fromName, ENT_QUOTES), $fromEmail),

    ];



    if (!empty($args['reply_to'])) {

      $rtEmail = sanitize_email($args['reply_to']);

      if ($rtEmail) {

        $rtName = isset($args['reply_to_name']) ? wp_specialchars_decode($args['reply_to_name'], ENT_QUOTES) : '';

        $headers[] = 'Reply-To: ' . ($rtName ? "$rtName <$rtEmail>" : $rtEmail);

      }

    }

    return $headers;

  }

}



if (!function_exists('abc_format_when_line')) {

  /**
   * Returns: "Mon, Sep 22, 2025 at 10:30 (Timezone, UTC+03:00) — your local time: 09:30 (Europe/Berlin)"
   * If $client_tz is empty/invalid, the "your local time" part is omitted.
   *
   * $dtSite is treated as the BUSINESS timezone from plugin settings
   * and we display both the human name and the current UTC offset (so DST is reflected: +02:00 / +03:00).
   */
  function abc_format_when_line(DateTime $dtSite, string $client_tz = '') : string {

    // 1) Use business timezone from plugin settings
    try {
      $tzString = abc_get_timezone(); // Always use business timezone from settings
      $siteTz = new DateTimeZone($tzString);
      $dtSite = (clone $dtSite)->setTimezone($siteTz);
    } catch (Exception $e) {
      // If anything goes wrong, just keep the original timezone
      $siteTz = $dtSite->getTimezone();
    }

    // 2) Build a nice label for the site timezone
    $siteTzName = $siteTz instanceof DateTimeZone ? $siteTz->getName() : 'site time';

    // Site offset like +03:00 or +02:00 (DST-aware)
    $offSec = (int) $dtSite->getOffset();
    $sign   = ($offSec >= 0) ? '+' : '-';
    $offSec = abs($offSec);
    $offLbl = sprintf('%s%02d:%02d', $sign, floor($offSec / 3600), (int) floor(($offSec % 3600) / 60));

    // Mon, Sep 22, 2025 at 10:30  (24h format)
    $siteStr = $dtSite->format('D, M j, Y \a\t H:i');

    // Example: "Mon, Sep 22, 2025 at 10:30 (Timezone, UTC+03:00)"
    $out = sprintf(
      '%s (%s, UTC%s)',
      $siteStr,
      esc_html($siteTzName),
      esc_html($offLbl)
    );

    // 3) Optional user's local time if we have an IANA TZ from the browser
    if ($client_tz) {
      try {
        $dtLocal = (clone $dtSite)->setTimezone(new DateTimeZone($client_tz));

        $out .= sprintf(
          ' — %s',
          sprintf(
            /* translators: 1: local time, 2: IANA zone */
            esc_html__('your local time: %1$s (%2$s)', 'abc'),
            esc_html($dtLocal->format('H:i')),
            esc_html($client_tz)
          )
        );
      } catch (Exception $e) {
        // ignore invalid tz
      }
    }

    return $out;
  }

}

if (!function_exists('abc_build_ics_file')) {
  function abc_build_ics_file($rec){
    // Ensure uploads subdir exists
    $upload = wp_upload_dir();
    $dir = trailingslashit($upload['basedir']) . 'abc-bookings';
    if (!wp_mkdir_p($dir)) return '';

    // ---- Helpers: ICS escaping + line folding (75 octets per RFC 5545)
    $escape_ics = function($s){
      // Convert to plain text, escape special chars
      $s = (string) $s;
      $s = str_replace(["\\", ";", ",", "\r\n", "\n", "\r"], ["\\\\", "\;", "\,", "\\n", "\\n", "\\n"], $s);
      return $s;
    };
    $fold = function($line){
      // Fold at 73 chars + 2 continuation bytes ~= 75 octets
      $out = '';
      $line = (string) $line;
      $len = strlen($line);
      for ($i = 0; $i < $len; $i += 73) {
        $chunk = substr($line, $i, 73);
        $out  .= ($i ? "\r\n " : "") . $chunk; // continuation lines start with one space
      }

      return $out;
    };
    $add = function(&$buf, $name, $value) use ($fold){
      $buf[] = $fold($name . ':' . $value);
    };

    // ---- Event times
    // $rec['ms'] is the exact UTC instant (stored from site-local selection).
    $start = (new DateTime('@' . ((int)$rec['ms'] / 1000)))->setTimezone(new DateTimeZone('UTC'));
    $end   = (clone $start)->modify('+' . ((int)$rec['mins']) . ' minutes');

    // ---- Core fields
    $uidHost = parse_url(home_url(), PHP_URL_HOST);
    $uid     = (($rec['id'] ?? uniqid('abc_', true)) . '@' . $uidHost);
    $summary = abc_get_event_title();

    // Meeting link / description / location

    $meet = !empty($rec['meet']) ? $rec['meet'] : (function_exists('abc_get_meet_link') ? abc_get_meet_link() : '');

    $name  = $rec['name']  ?? '';

    $email = $rec['email'] ?? '';

    $notes = $rec['notes'] ?? '';



$desc  = "Booking with {$name} ({$email})\\n";

if ($meet) $desc .= "Meeting link: {$meet}";



// Human-friendly time line (site + optional client tz)

if (!empty($rec['ms'])) {

  $dtSite = (new DateTime('@' . ((int)$rec['ms'] / 1000)))->setTimezone(new DateTimeZone(abc_get_timezone()));

  $whenHuman = abc_format_when_line($dtSite, (string)($rec['client_tz'] ?? ''));

  $desc .= "\\nWhen: " . $whenHuman;

}



if ($notes) $desc .= "\\nNotes: " . $notes;



    $loc   = $meet ?: 'Online meeting';

    $url   = home_url('/');



    // ---- Build VCALENDAR/VEVENT

    $lines = [];

    $lines[] = 'BEGIN:VCALENDAR';

    $lines[] = 'VERSION:2.0';

    $lines[] = 'PRODID:-//' . abc_get_business_name() . '//Booking//EN';

    $lines[] = 'CALSCALE:GREGORIAN';

    $lines[] = 'METHOD:REQUEST';



    $lines[] = 'BEGIN:VEVENT';

    // UTC timestamps ensure recipients see local time automatically in their calendar

    $lines[] = 'UID:' . $uid;

    $lines[] = 'DTSTAMP:' . gmdate('Ymd\THis\Z');

    $lines[] = 'DTSTART:' . $start->format('Ymd\THis\Z');

    $lines[] = 'DTEND:'   . $end->format('Ymd\THis\Z');



    // Optional ORGANIZER/ATTENDEE (lets mail clients add Reply-To etc.)

    if ($email) {

      // Escape common chars in CN; ATTENDEE mailto should not be escaped

      $cn = $escape_ics($name ?: $email);

      $lines[] = 'ORGANIZER;CN=' . $cn . ':MAILTO:' . sanitize_email(get_option('admin_email'));

      $lines[] = 'ATTENDEE;CN=' . $cn . ';ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION:MAILTO:' . sanitize_email($email);

    }



    // Text fields (escape + fold)

    $add($lines, 'SUMMARY',     $escape_ics($summary));

    $add($lines, 'DESCRIPTION', $escape_ics($desc));

    $add($lines, 'LOCATION',    $escape_ics($loc));

    $add($lines, 'URL',         $escape_ics($url));



    // Gentle 10-minute reminder

    $lines[] = 'BEGIN:VALARM';

    $lines[] = 'TRIGGER:-PT10M';

    $lines[] = 'ACTION:DISPLAY';

    $add($lines, 'DESCRIPTION', $escape_ics('Reminder'));

    $lines[] = 'END:VALARM';



    $lines[] = 'END:VEVENT';

    $lines[] = 'END:VCALENDAR';



    $ics = implode("\r\n", $lines) . "\r\n";



    // ---- Write file

    $path = trailingslashit($dir) . (($rec['id'] ?? uniqid('ics_', true)) . '.ics');

    file_put_contents($path, $ics);



    return $path;

  }

}



/* ============================================================================

 * PERSISTENCE + SLOT UTILS (needed by Approve/Decline)

 * ==========================================================================*/

if ( ! function_exists('abc_put_records') ) {

  // Save the whole records array back to WP options.

  function abc_put_records(array $recs) : void {

    update_option('abc_booking_records', $recs, false);

  }

}



if ( ! function_exists('abc_unlock_slot') ) {

  /**

   * Free a locked slot. We now store EXACT slots only (no buffer).

   * For safety, we also remove a legacy buffered follower if it exists.

   *

   * @param int $ms   Epoch milliseconds of the slot (site timezone instant).

   * @param int $mins Slot length in minutes (used only to clean legacy buffer).

   */

  function abc_unlock_slot($ms, $mins) : void {

    $locked = get_option('abc_booking_bookings', []);

    if (!is_array($locked)) $locked = [];



    $ms     = (int) $ms;

    $stepMs = max(0, (int) $mins) * 60 * 1000;



    // Always remove the exact slot:

    unset($locked[$ms]);



    // Legacy cleanup: if a buffered follower was stored in the past, remove it too.

    if ($stepMs > 0 && isset($locked[$ms + $stepMs])) {

      unset($locked[$ms + $stepMs]);

    }



    update_option('abc_booking_bookings', $locked, false);

  }

}

if (!function_exists('abc_signature_block_html')) {
  function abc_signature_block_html() : string {
    $s = abc_get_settings();
    $name  = $s['ownerName'] ?: '';
    $brand = $s['businessName'] ?: '';
    $site  = $s['websiteUrl'] ?: home_url();
    $phone = $s['phoneNumber'] ?: '';

    $html = '<p>';
    if ($name) $html .= esc_html($name) . '<br>';
    if ($brand) $html .= esc_html($brand) . '<br>';
    if ($site) $html .= '<a href="' . esc_url($site) . '">' . esc_html($site) . '</a><br>';
    if ($phone) $html .= esc_html($phone);
    $html .= '</p>';
    
    return $html;
  }
}

if (!function_exists('abc_email_user_confirm')) {
  function abc_email_user_confirm(array $rec) : void {
    $to = sanitize_email($rec['email'] ?? '');
    if (!$to) return;
$tz_obj = new DateTimeZone(abc_get_timezone()); // Use business timezone from settings

$ts      = (int) floor(((int)($rec['ms'] ?? 0)) / 1000);
$dtSite  = (new DateTime('@'.$ts))->setTimezone($tz_obj);

    $meet = !empty($rec['meet']) ? esc_url($rec['meet']) : esc_url( abc_get_meet_link() );

    $greetName = isset($rec['name']) ? trim((string)$rec['name']) : '';
    $greeting  = $greetName !== '' ? sprintf(__('Hello %s,', 'abc'), esc_html($greetName)) : __('Hello,', 'abc');

    $subject = __('Your consultation is confirmed', 'abc');

    $body  = '';
    $body .= '<p>' . $greeting . '</p>';
    $body .= '<p>' . esc_html__('Thank you. Your consultation is confirmed.', 'abc') . '</p>';

    // New single-line time sentence
    $whenLine = abc_format_when_line($dtSite, (string)($rec['client_tz'] ?? ''));
    $body .= sprintf('<p><strong>%s</strong> %s</p>', esc_html__('When:', 'abc'), esc_html($whenLine));

    $body .= '<p>' . esc_html__('At the time of your appointment, click the button below to join the Google Meet:', 'abc') . '</p>';
    $body .= sprintf(
      '<p><a href="%s" style="display:inline-block;padding:10px 16px;background:#1a73e8;color:#fff;text-decoration:none;border-radius:6px;">%s</a></p>',

      $meet,

      esc_html__('Join meeting', 'abc')
    );
    $body .= sprintf(
      '<p style="margin-top:8px">%s <br><a href="%s">%s</a></p>',
      esc_html__("If the button doesn't work, copy and paste this link into your browser:", 'abc'),
      $meet,
      esc_html($meet)
    );
    $body .= '<p style="margin-top:12px">' . esc_html__('Tip: Use the attached .ics file to add this to your calendar.', 'abc') . '</p>';
    $body .= abc_signature_block_html();

    $attachments = [];
    if (function_exists('abc_build_ics_file')) {
      $ics = abc_build_ics_file($rec);
      if ($ics) $attachments[] = $ics;
    }

    $headers = function_exists('abc_mail_headers_html')

      ? abc_mail_headers_html()

      : ['Content-Type: text/html; charset=UTF-8'];



    wp_mail($to, $subject, $body, $headers, $attachments);

  }

}



if (!function_exists('abc_email_user_decline')) {

  function abc_email_user_decline(array $rec) : void {

    $to = sanitize_email($rec['email'] ?? '');

    if (!$to) return;



    // Site timezone for consistent display (matches modal + admin)

$tz_obj  = new DateTimeZone(abc_get_timezone()); // Use business timezone from settings

$tz_name = abc_get_timezone(); // Use business timezone name



$whenLine = '';

if (!empty($rec['ms'])) {

  $ts     = (int) floor(((int)$rec['ms'])/1000);

  $dtSite = (new DateTime('@'.$ts))->setTimezone($tz_obj);

}



    // Friendly subject

    $subject = __('About your consultation request', 'abc');



    // Greeting (use their name if provided)

    $greetName = isset($rec['name']) ? trim((string)$rec['name']) : '';

    $greeting  = $greetName !== '' ? sprintf(__('Hello %s,', 'abc'), esc_html($greetName)) : __('Hello,', 'abc');



    // Body: clear, polite, with next step and contact address

    $body = sprintf(

      '<p>%s</p>

       <p>%s</p>

       %s

       <p>%s <a href="mailto:%s">%s</a> %s</p>

       <p>%s</p>

       %s',

      $greeting,

      esc_html__('Thank you for your request. After review, I am not able to confirm this appointment.', 'abc'),

      // Reason (verification / precaution)

      '<p>' . esc_html__('Some details could not be verified, so I\'m being careful.', 'abc') . '</p>',

      esc_html__('If you believe this is an error, please email', 'abc'),

      abc_get_contact_email(),

      abc_get_contact_email(),

      esc_html__('and I will review it quickly.', 'abc'),

      esc_html__('I appreciate your understanding.', 'abc'),

      abc_signature_block_html()

    );

    // Insert the requested-time line (if we had a timestamp)
    if ($whenLine) {
      // place it after the first two paragraphs
      $body = preg_replace('/(<\/p>)(\s*<p>)/', '$1' . $whenLine . '$2', $body, 1) ?: ($whenLine . $body);
    }

    // Headers

    $headers = function_exists('abc_mail_headers_html')
      ? abc_mail_headers_html()
      : ['Content-Type: text/html; charset=UTF-8'];

    wp_mail($to, $subject, $body, $headers);
  }
}

/* ============================================================================
 * APPROVE / DECLINE HANDLERS (Meet link wired)
 * ==========================================================================*/

add_action('admin_post_abc_approve', function(){

  if (!current_user_can('manage_options')) wp_die('Nope');
  check_admin_referer('abc_change');

  $id   = isset($_GET['id']) ? sanitize_text_field((string)$_GET['id']) : '';
  $recs = get_option('abc_booking_records', []);
  if (!is_array($recs) || !isset($recs[$id])) {
    wp_redirect( admin_url('options-general.php?page=abc-booking-requests') );
    exit;
  }

  $rec = $recs[$id];
  $rec['status'] = 'approved';
  $rec['meet']   = abc_get_meet_link(); // <-- set Meet URL for emails/ICS

  $recs[$id] = $rec;
  abc_put_records($recs);

  // Send user confirmation (your existing function should use $rec['meet'])
  if (function_exists('abc_email_user_confirm')) abc_email_user_confirm($rec);



  wp_redirect( admin_url('options-general.php?page=abc-booking-requests&msg=approved') );

  exit;

});



add_action('admin_post_abc_decline', function(){

  if (!current_user_can('manage_options')) wp_die('Nope');

  check_admin_referer('abc_change');



  $id   = isset($_GET['id']) ? sanitize_text_field((string)$_GET['id']) : '';

  $recs = get_option('abc_booking_records', []);

  if (!is_array($recs) || !isset($recs[$id])) {

    wp_redirect( admin_url('options-general.php?page=abc-booking-requests') );

    exit;

  }



  $rec = $recs[$id];



  // free the slot + buffer so others can book it

  if (function_exists('abc_unlock_slot')) abc_unlock_slot($rec['ms'], $rec['mins']);



  $rec['status'] = 'declined';

  $recs[$id] = $rec;

  abc_put_records($recs);



  if (function_exists('abc_email_user_decline')) abc_email_user_decline($rec);



  wp_redirect( admin_url('options-general.php?page=abc-booking-requests&msg=declined') );

  exit;

});

/* ============================================================================

 * FRONTEND: Shortcode (enqueues JS + prints modal once in footer)

 * [abc_booking]

 * ==========================================================================*/

add_shortcode('abc_booking', function ($atts) {

  // 0) Language detection: Polylang first, else WP locale

  $lang = function_exists('pll_current_language')

    ? pll_current_language('slug')           // 'bg', 'en', etc.

    : substr(get_locale(), 0, 2);



  // 1) Defaults per language

$defaults = [
    'button'  => ($lang === 'bg')
        ? 'Заявете консултация'
        : 'Book a meeting',
    'success' => ($lang === 'bg')
        ? 'Благодаря! Часът е запазен.'
        : 'Thanks! Your slot is booked.',
    'variant' => 'default', // e.g. 'hero', 'nav', etc.
    'class'   => '',        // extra custom classes if needed
    // optional: 'consent' can be passed in the shortcode
];

  $a = shortcode_atts($defaults, $atts, 'abc_booking');

  $btn_text = trim($a['button']) ?: $defaults['button'];
  // Build button classes: base + variant + optional extra class
  $classes = ['abc-booking-open', 'cta-btn'];

  if (!empty($a['variant']) && $a['variant'] !== 'default') {
    $classes[] = 'abc-booking--' . sanitize_html_class($a['variant']);
  }

  if (!empty($a['class'])) {
    $classes[] = sanitize_html_class($a['class']);
  }

  $class_attr = implode(' ', $classes);



  // 2) Enqueue booking CSS from plugin folder
  
  $css_src  = plugin_dir_url(__FILE__) . 'abc-booking.css';
  
  $css_path = plugin_dir_path(__FILE__) . 'abc-booking.css';
  
  $css_ver  = file_exists($css_path) ? (string) filemtime($css_path) : '1.0.0';
  
  wp_enqueue_style('abc-booking', $css_src, [], $css_ver);
  
  // Add inline CSS for appearance customizations
  $s = abc_get_settings();
  $primary_color = esc_attr($s['primaryColor']);
  $primary_color_dark = esc_attr($s['primaryColorDark']);
  $accent_color = esc_attr($s['accentColor']);
  $accent_color_dark = esc_attr($s['accentColorDark']);
  
  // Map button shape to radius value
  $radius_map = [
    'square'    => '0px',
    'slightly'  => '8px',
    'rounded'   => '16px',
    'very'      => '24px',
  ];
  $radius = $radius_map[$s['buttonShape']] ?? '16px';
  
  $custom_css = "
:root {
  --abc-primary: {$primary_color};
  --abc-accent: {$accent_color};
  --abc-radius: {$radius};
}

@media (prefers-color-scheme: dark) {
  :root {
    --abc-primary: {$primary_color_dark};
    --abc-accent: {$accent_color_dark};
  }
}
";
  
  wp_add_inline_style('abc-booking', $custom_css);
  
  
  
  // 3) Enqueue booking JS in footer + localize config

  $src  = plugin_dir_url(__FILE__) . 'abc-booking.js';

  $path = plugin_dir_path(__FILE__) . 'abc-booking.js';

  $ver  = file_exists($path) ? (string) filemtime($path) : '1.0.0';

wp_enqueue_script('abc-booking', $src, [], $ver, ['in_footer' => true, 'strategy' => 'defer']);

// Use business timezone from plugin settings (not WordPress timezone)
$tz  = !empty($s['timezone']) ? $s['timezone'] : 'UTC';
$loc = function_exists('determine_locale') ? determine_locale() : get_locale();


  $cfg = [

    'ajax'                => admin_url('admin-ajax.php'),

    'nonce'               => wp_create_nonce('abc_booking_nonce'),

    'dayStart'            => $s['dayStart'],

    'dayEnd'              => $s['dayEnd'],

    'slotMinutes'         => (int) $s['slotMinutes'],

    'manualDisabled'      => $s['manualDisabled'],

    'blackoutRecurring'   => $s['blackoutRecurring'],

    'manualDisabledTimes' => $s['manualDisabledTimes'],
    
    'blockWeekends'       => (bool) $s['blockWeekends'],
    
    'blockToday'          => (bool) $s['blockToday'],

    'tz'                  => $tz,

    'locale'              => $loc,

'texts' => [

  // Existing
  'needSlot' => __('Select a date and time first.', 'abc'),
  'missing'  => __('Please complete all required fields.', 'abc'),
  'locked'   => __('Sorry, that time was just taken. Pick another.', 'abc'),
  'error'    => __('Something went wrong. Please try again.', 'abc'),

  // Picker / calendar UI
  'noDateSelected' => __('No date selected', 'abc'),
  'selectTime'     => __('Select a time', 'abc'),
  'chooseTime'     => __('Choose a time', 'abc'),
  'selectYear'     => __('Select year', 'abc'),
  'calendarLabel'  => __('Calendar', 'abc'),
  'calHelp'        => __('Switch to focus mode and use Left/Right to move by day. Use Up/Down to move by week. Press Enter to select.', 'abc'),

  // Announcements / aria glue
  'selectedDatePrefix' => __('Selected date: ', 'abc'),
  'dateSelectedPrefix' => __('Date selected: ', 'abc'),
  'ariaUnavailableGlue'=> __(' - unavailable: ', 'abc'),
  'ariaSelectedGlue'   => __(' - selected', 'abc'),

  // Disabled reasons
  'reasonPastDate'         => __('past date', 'abc'),
  'reasonWeekend'          => __('weekend', 'abc'),
  'reasonUnavailableDate'  => __('unavailable date', 'abc'),
  'reasonBlockedDate'      => __('blocked date', 'abc'),
  'reasonTodayNotBookable' => __('today (not bookable)', 'abc'),

  // Validation
  'errNameRequired'     => __('Name is required.', 'abc'),
  'errEmailRequired'    => __('Email is required.', 'abc'),
  'errEmailInvalid'     => __('Enter a valid email address.', 'abc'),
  'errNotesRequired'    => __('Please add a short note about what you want to discuss.', 'abc'),
  'errConsentRequired'  => __('Please confirm you agree to the Consultation Terms and Privacy Policy.', 'abc'),
  'errDateRequired'     => __('Select a date.', 'abc'),
  'errTimeRequired'     => __('Choose a time.', 'abc'),
  'errGenericRequired'  => __('This field is required.', 'abc'),

  // Success UI (replace the old $a['success'])
  'successHeading' => __('Thanks! Your booking request was sent.', 'abc'),
  'successWhen'    => __('When:', 'abc'),
  'successNext'    => __('You will receive a confirmation email with the meeting details and a calendar invite.', 'abc'),
  'close'          => __('Close', 'abc'),
  'bookingSentAnnounce' => __('Booking request sent.', 'abc'),
  'successLocalTimeLabel' => __('Your local time:', 'abc'),
  'successSiteTimeLabel'  => __('site time', 'abc'),

  // Misc
  'selectionCleared' => __('Selection cleared.', 'abc'),
  'formCleared'      => __('Form cleared.', 'abc'),
  'timePrefix'       => __('Time: ', 'abc'),
  'timeSelectedPrefix' => __('Time selected: ', 'abc'),
  'yourTimeSuffixPrefix' => __(' — your time ', 'abc'),

  // TZ note template
  'tzNoteTemplate' => __('All times are shown in {siteTz}. Current site time: {siteNow}. Your device time: {devNow} ({devTz}).', 'abc'),
],

  ];

  wp_localize_script('abc-booking', 'ABC_BOOKING', $cfg);



  // 4) Binder AFTER the main script so first click always works (no inline <script> in markup)

  $inline = <<<JS

(function(){

  // Capture user's IANA timezone into hidden input for PHP emails/ICS

  try {

    var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';

    var tzInput = document.getElementById('abc-client-tz');

    if (tzInput && tz) tzInput.value = tz;

  } catch(e){}



  document.addEventListener('click', function(ev){

    var btn = ev.target.closest && ev.target.closest('.abc-booking-open');

    if (!btn) return;

    ev.preventDefault();



    // Call the real opener (exposed by abc-booking.js)
if (typeof window.ABCBookingOpen === 'function') {
  window.ABCBookingOpen(btn);   // <- pass the button that was clicked
  return;
}

    // If optimizer deferred JS, wait briefly
    var start = Date.now(), limit = 6000, t = setInterval(function(){
      if (typeof window.ABCBookingOpen === 'function') {
        clearInterval(t);
        window.ABCBookingOpen();
      } else if (Date.now() - start > limit) {
        clearInterval(t);
        // shell stays visible as graceful fallback
      }

    }, 40);
  }, { passive:false });
})();

JS;
  wp_add_inline_script('abc-booking', $inline, 'after');

  // 5) Print the modal once in the footer
  add_action('wp_footer', 'abc_render_booking_modal', 1);

  // Pass consent text to the renderer
  $GLOBALS['abc_booking_modal_consent'] = !empty($a['consent'])
    ? $a['consent']
    : __('I agree to the Consultation Terms and Privacy Policy.', 'abc');

  // 6) Return only the trigger button (tooltip is handled in CSS via ::after)
  return sprintf(
    '<button class="%s" type="button" aria-haspopup="dialog" aria-controls="abc-booking-modal">%s</button>',
    esc_attr($class_attr),
    esc_html($btn_text)
  );
});

// ---------------------------------------------------------------------

// Footer renderer: prints the modal once at the end of <body>
// ---------------------------------------------------------------------
if ( ! function_exists('abc_render_booking_modal') ) {
  function abc_render_booking_modal() {
    static $printed = false;
    if ($printed) return;
    $printed = true;

    $s = abc_get_settings();
    $modal_title = $s['modalTitle'] ?: 'Book a consultation';

    $consent_text = isset($GLOBALS['abc_booking_modal_consent'])
      ? $GLOBALS['abc_booking_modal_consent']
      : __('I agree to the Consultation Terms and Privacy Policy.', 'abc');
    ?>

<div id="abc-booking-modal"
     class="abc-modal"
     hidden
     role="dialog"
     aria-modal="true"
     aria-labelledby="abc-cal-heading">

  <div class="abc-modal__backdrop" data-close></div>

  <div class="abc-modal__panel" role="document" tabindex="-1">

    <button type="button"
            class="abc-modal__close"
            data-close
            aria-label="<?php esc_attr_e('Close','abc'); ?>">×</button>

    <h1 id="abc-cal-heading" class="abc-modal-title">
      <?php echo esc_html($modal_title); ?>
    </h1>

    <p id="abc-cal-reqnote" class="abc-required-note">
      <?php esc_html_e('Fields marked with','abc'); ?>
      <span class="abc-req-star" >*</span>
      <?php esc_html_e('are required.','abc'); ?>
    </p>

    <form id="abc-booking-form" class="abc-form" method="post" novalidate>

      <!-- Hidden values -->
      <input type="hidden" id="abc-date" name="date">
      <input type="hidden" id="abc-time" name="time">
      <input type="hidden" id="abc-client-tz" name="client_tz">

      <!-- =========================
           Layout wrapper
           ========================= -->
      <div class="abc-form-layout">

        <!-- Row 1: left fields + right calendar -->
        <div class="abc-form-row abc-form-row--top">

<!-- Left column (top 3 identity fields) -->
<div class="abc-form-col abc-form-col--fields abc-form-left-top">

  <div class="abc-identity-group">
<!-- Name -->
<p class="abc-field abc-field--name">
  <label for="abc-name">
    <?php esc_html_e('First and last name','abc'); ?>
    <span class="abc-req-star" aria-hidden="true">*</span>
  </label><br>
  <input id="abc-name"
         type="text"
         name="name"
         required
         autocomplete="name"
         placeholder="John Smith">
</p>

<!-- Email -->
<p class="abc-field abc-field--email">
  <label for="abc-email">
    <?php esc_html_e('Email','abc'); ?>
    <span class="abc-req-star" aria-hidden="true">*</span>
  </label><br>
  <input id="abc-email"
         type="email"
         name="email"
         required
         autocomplete="email"
         inputmode="email"
         placeholder="name@example.com">
</p>

    <!-- Website -->
    <p class="abc-field abc-field--site">
<label for="abc-site" class="abc-label">
  <?php esc_html_e( 'Website', 'abc' ); ?>
  <span class="abc-label-optional">
    <?php esc_html_e( '(optional)', 'abc' ); ?>
  </span>
</label><br>
  <input
    id="abc-site"
    type="url"
    name="site"
    inputmode="url"
    autocomplete="url"
    placeholder="https://your-site.com">
</p>

  </div>

</div>

<!-- Notes (spans full width on desktop grid) -->
<p class="abc-field abc-field--notes">
  <label for="abc-notes">
    <?php esc_html_e('Discussion details','abc'); ?>
    <span class="abc-req-star" aria-hidden="true">*</span>
  </label><br>

  <textarea id="abc-notes"
            name="notes"
            rows="4"
            maxlength="1500"
            required
            placeholder="<?php esc_attr_e('What is the meeting about?','abc'); ?>"></textarea>
</p>

<!-- Right column (calendar) -->
<div class="abc-form-col abc-form-col--calendar abc-form-calendar">
            <!-- Calendar stays HERE in DOM (after the 4 fields) -->
            <div class="abc-cal" aria-label="<?php esc_attr_e('Select a date','abc'); ?>">

<p class="abc-cal-label" id="abc-cal-label">
  <?php esc_html_e('Select a date','abc'); ?>
</p>

              <div class="abc-cal-toolbar">
                <button class="abc-cal-prev" type="button"
                        aria-label="<?php esc_attr_e( 'Previous month', 'abc' ); ?>">&lsaquo;</button>

                <h2 id="abc-cal-title" class="abc-cal-title"></h2>

                <button class="abc-cal-next" type="button"
                        aria-label="<?php esc_attr_e( 'Next month', 'abc' ); ?>">&rsaquo;</button>

                <label class="abc-yearwrap">
                  <span class="abc-visually-hidden"><?php esc_html_e('Year','abc'); ?></span>
                  <select id="abc-cal-year"></select>
                </label>
              </div>

              <div class="abc-cal-grid"
                   id="abc-cal-grid"
                   role="grid"
                   aria-labelledby="abc-cal-title"></div>
            </div>

          </div>
        </div>

        <!-- Row 2: full-width remainder -->
        <div class="abc-form-row abc-form-row--rest">
          <div class="abc-form-full abc-form-left-rest">

            <!-- Date group: Selected date + Clear date kept together -->
            <div class="abc-date-group" role="group">

              <p class="abc-field abc-field--date abc-date-field">
                <label id="abc-date-group-label" for="abc-date-display" class="abc-label">
                  <?php esc_html_e('Selected date','abc'); ?>
                  <span class="abc-req-star" aria-hidden="true">*</span>
                </label><br>
                <input id="abc-date-display" type="text" class="abc-date-display" readonly required
                       placeholder="<?php esc_attr_e('No date selected','abc'); ?>">
              </p>

              <div class="abc-date-actions">
                <button class="abc-clear-date" type="button">
                  <?php esc_html_e('Clear date','abc'); ?>
                </button>
              </div>

            </div>

            <div class="abc-field abc-field--time abc-time-native">
              <label for="abc-time-select" class="abc-label">
                <?php esc_html_e('Time','abc'); ?>
                <span class="abc-req-star" aria-hidden="true">*</span>
              </label>
              <select id="abc-time-select" required aria-required="true" disabled></select>
            </div>

            <p id="abc-tz-note" role="note"></p>

            <p class="abc-field abc-field--consent abc-consent">
              <label class="abc-consent__label">
                <input type="checkbox" name="consent" value="1" required>
                <span class="abc-consent__text">
                  <?php echo wp_kses_post( $consent_text ); ?>
                  <span class="abc-req-star" aria-hidden="true">*</span>
                </span>
              </label>
            </p>

            <p id="abc-privacy-note" class="abc-privacy-note">
              <?php esc_html_e('Personal data (name and email) is used to schedule and prepare for the consultation. For details, see the','abc'); ?>
                <a href="<?php echo abc_get_legal_url('privacy'); ?>">
<?php esc_html_e( 'Privacy Policy', 'abc' ); ?>
</a>.
            </p>

            <p class="abc-terms-note">
              <?php esc_html_e('By booking, you agree to the','abc'); ?>
                <a href="<?php echo abc_get_legal_url('terms'); ?>">
<?php esc_html_e( 'Consultation Terms', 'abc' ); ?>
</a>.
            </p>

            <!-- Actions: Clear form (secondary) + Submit (primary) -->
            <div class="abc-actions">
              <button type="button" class="abc-action abc-clear-form">
                <?php esc_html_e('Clear form','abc'); ?>
              </button>

              <button type="submit" class="abc-action abc-submit cta-btn">
                <?php esc_html_e('Book','abc'); ?>
              </button>
            </div>

            <!-- Honeypots -->
            <p class="abc-hp abc-visually-hidden" aria-hidden="true">
              <label for="abc-hp-one">Extra field</label>
              <input id="abc-hp-one" name="hp_one" type="text" tabindex="-1" autocomplete="off">
            </p>

            <p class="abc-hp abc-visually-hidden" aria-hidden="true">
              <label for="abc-hp-two">Extra field</label>
              <input id="abc-hp-two" name="hp_two" type="text" tabindex="-1" autocomplete="off">
            </p>

            <input class="abc-hp abc-visually-hidden" aria-hidden="true"
                   id="abc-hp-three" name="hp_three" type="text" tabindex="-1" autocomplete="off">

            <input type="hidden" name="hp_ts" value="<?php echo esc_attr( time() ); ?>">

          </div>
        </div>

      </div>
      <!-- /abc-form-layout -->

    </form>

    <!-- These are NOT inside the form (good) -->
    <div class="abc-alert" role="alert" aria-live="polite"></div>
    <div class="abc-success" hidden></div>
    <div class="abc-sr abc-visually-hidden" aria-live="polite" tabindex="-1"></div>

  </div>
</div>

<?php
    // end modal renderer
  }
}

/* ============================================================================
 * AJAX: AVAILABILITY

 * ==========================================================================*/
add_action('wp_ajax_abc_get_availability',      'abc_ajax_get_availability');

add_action('wp_ajax_nopriv_abc_get_availability','abc_ajax_get_availability');

function abc_ajax_get_availability() {

    check_ajax_referer('abc_booking_nonce', 'nonce');



    // Site TZ (used only to format labels)

$tz = new DateTimeZone(abc_get_timezone()); // Use business timezone from settings



    // Settings

    $s      = abc_get_settings();

    $stepMs = (int) ($s['slotMinutes']) * 60 * 1000;



    // Stored locks: we will treat the **exact ms** as booked.

    // If you previously stored buffers, we'll ignore them here (see cleanup below).
    $locked = get_option('abc_booking_bookings', []);
    if (!is_array($locked)) $locked = [];

    // Build label map per date
    $lockedLabels = []; // [ 'YYYY-MM-DD' => ['HH:MM', ...] ]
    foreach ($locked as $msStr => $trueVal) {
        $ms  = (int) $msStr;
        $dt  = (new DateTime('@' . intval($ms / 1000)))->setTimezone($tz);
        $date = $dt->format('Y-m-d');
        $hhmm = $dt->format('H:i');

        if (!isset($lockedLabels[$date])) $lockedLabels[$date] = [];
        if (!in_array($hhmm, $lockedLabels[$date], true)) {
            $lockedLabels[$date][] = $hhmm;
        }
    }

    // Keep times sorted for each date (helps the UI)

    foreach ($lockedLabels as $dateKey => $arr) {

        sort($arr, SORT_STRING); // "09:30", "10:00", ...

        $lockedLabels[$dateKey] = $arr;

    }



    // Legacy epoch list (JS ignores it but harmless to keep)

    $legacyEpochs = array_map('intval', array_keys($locked));



    wp_send_json_success([

        'locked'       => $legacyEpochs,   // legacy; harmless to keep

        'lockedLabels' => $lockedLabels,   // JS uses this

    ]);

}



/* ============================================================================

 * HELPERS (top-level): record storage + admin email

 * ==========================================================================*/

if ( ! function_exists('abc_store_booking_record') ) {

  function abc_store_booking_record($ms, $mins, $date, $time, $name, $email, $notes = '', $client_tz = '') {

    $recs = get_option('abc_booking_records', []);

    if (!is_array($recs)) $recs = [];



    $id = uniqid('abc_', true);

    $recs[$id] = [

      'id'        => $id,

      'ms'        => (int) $ms,

      'mins'      => (int) $mins,

      'date'      => sanitize_text_field($date),

      'time'      => sanitize_text_field($time),

      'name'      => sanitize_text_field($name),

      'email'     => sanitize_email($email),

      'notes'     => wp_strip_all_tags((string) $notes),

      'client_tz' => $client_tz ? sanitize_text_field($client_tz) : '',

      'status'    => 'pending',

    ];



    update_option('abc_booking_records', $recs, false);

    return $recs[$id];

  }

}



if ( ! function_exists('abc_email_admin_pending') ) {

    function abc_email_admin_pending(array $rec) : void {

        $admin = sanitize_email( get_option('admin_email') );

        if ( ! $admin ) return;



        // Site timezone (matches modal/admin UI)

        $tz_obj = new DateTimeZone(abc_get_timezone());





        // Build the site-local DateTime for the requested slot

        $ts     = (int) floor(((int)($rec['ms'] ?? 0)) / 1000);

        $dtSite = (new DateTime('@' . $ts))->setTimezone($tz_obj);



        // Human strings

        // Used in the subject (simple, site-local pretty date/time)

        $when = $dtSite->format('l, F j, Y \a\t g:i A');



        // Used in the email body (unified line: site time + optional client TZ)

        $whenLine = abc_format_when_line($dtSite, (string)($rec['client_tz'] ?? ''));



        // Approve/Decline links

        $id           = isset($rec['id']) ? (string)$rec['id'] : '';

        $requests_url = admin_url('options-general.php?page=abc-booking-requests');

        $approve_url  = $id ? wp_nonce_url( admin_url('admin-post.php?action=abc_approve&id='  . rawurlencode($id)), 'abc_change' ) : $requests_url;

        $decline_url  = $id ? wp_nonce_url( admin_url('admin-post.php?action=abc_decline&id=' . rawurlencode($id)), 'abc_change' ) : $requests_url;



        // Requester details

        $name  = isset($rec['name'])  ? esc_html($rec['name'])  : '';

        $email = isset($rec['email']) ? esc_html($rec['email']) : '';

        $notes = isset($rec['notes']) ? esc_html($rec['notes']) : '';

        // Subject
        $subject = sprintf(
            /* translators: 1: requester name/email, 2: when (site-local) */
            __('New booking request: %1$s - %2$s', 'abc'),
            ($name ?: $email ?: __('(no name)', 'abc')),
            $when
        );

        // Body

        $body = sprintf(

            '<p><strong>%s</strong> %s</p>

             <p><strong>%s</strong> %s<br><strong>%s</strong> %s</p>%s

             <p>

               <a href="%s" style="display:inline-block;padding:8px 12px;background:#0a7d32;color:#fff;text-decoration:none;border-radius:4px;margin-right:8px;">%s</a>

               <a href="%s" style="display:inline-block;padding:8px 12px;background:#b00020;color:#fff;text-decoration:none;border-radius:4px;">%s</a>

             </p>

             <p style="margin-top:8px"><a href="%s">%s</a></p>',

            esc_html__('When:', 'abc'), esc_html($whenLine),

            esc_html__('Name:', 'abc'),  ($name  ?: __('(not provided)', 'abc')),

            esc_html__('Email:', 'abc'), ($email ?: __('(not provided)', 'abc')),

            $notes ? '<p><strong>'.esc_html__('Notes:', 'abc').'</strong> '.$notes.'</p>' : '',

            esc_url($approve_url),  esc_html__('Approve', 'abc'),

            esc_url($decline_url),  esc_html__('Decline', 'abc'),

            esc_url($requests_url), esc_html__('Open Booking Requests', 'abc')

        );



        // Headers with Reply-To = requester (fallback to HTML-only if helper absent)

        $headers = function_exists('abc_mail_headers_html')

            ? abc_mail_headers_html([

                  'reply_to'      => ($rec['email'] ?? ''),

                  'reply_to_name' => ($rec['name']  ?? '')

              ])

            : ['Content-Type: text/html; charset=UTF-8'];



        wp_mail($admin, $subject, $body, $headers);

    }

}



if ( ! function_exists('abc_email_admin_notification') ) {

    function abc_email_admin_notification(array $rec) : void {

        $admin = sanitize_email( get_option('admin_email') );

        if ( ! $admin ) return;



        // Site timezone (matches modal/admin UI)

        $tz_obj = new DateTimeZone(abc_get_timezone());





        // Build the site-local DateTime for the requested slot

        $ts     = (int) floor(((int)($rec['ms'] ?? 0)) / 1000);

        $dtSite = (new DateTime('@' . $ts))->setTimezone($tz_obj);



        // Human strings

        // Used in the subject (simple, site-local pretty date/time)

        $when = $dtSite->format('l, F j, Y \a\t g:i A');



        // Used in the email body (unified line: site time + optional client TZ)

        $whenLine = abc_format_when_line($dtSite, (string)($rec['client_tz'] ?? ''));



        // Requester details

        $name  = isset($rec['name'])  ? esc_html($rec['name'])  : '';

        $email = isset($rec['email']) ? esc_html($rec['email']) : '';

        $notes = isset($rec['notes']) ? esc_html($rec['notes']) : '';

        // Subject
        $subject = sprintf(
            /* translators: 1: requester name/email, 2: when (site-local) */
            __('New booking confirmed: %1$s - %2$s', 'abc'),
            ($name ?: $email ?: __('(no name)', 'abc')),
            $when
        );

        // Body

        $body = sprintf(

            '<p><strong>%s</strong> %s</p>

             <p><strong>%s</strong> %s<br><strong>%s</strong> %s</p>%s
             
             <p>%s</p>',

            esc_html__('When:', 'abc'), esc_html($whenLine),

            esc_html__('Name:', 'abc'),  ($name  ?: __('(not provided)', 'abc')),

            esc_html__('Email:', 'abc'), ($email ?: __('(not provided)', 'abc')),

            $notes ? '<p><strong>'.esc_html__('Notes:', 'abc').'</strong> '.$notes.'</p>' : '',
            
            esc_html__('A confirmation email with meeting details has been sent to the attendee.', 'abc')

        );



        // Headers with Reply-To = requester

        $headers = function_exists('abc_mail_headers_html')

            ? abc_mail_headers_html([

                  'reply_to'      => ($rec['email'] ?? ''),

                  'reply_to_name' => ($rec['name']  ?? '')

              ])

            : ['Content-Type: text/html; charset=UTF-8'];

        // Attach ICS file for calendar synchronization
        $attachments = [];
        if (function_exists('abc_build_ics_file')) {
            $ics = abc_build_ics_file($rec);
            if ($ics) $attachments[] = $ics;
        }

        wp_mail($admin, $subject, $body, $headers, $attachments);

    }

}



/* ============================================================================
 * AJAX: BOOK (store chosen slot ONLY - no buffer)
 * ==========================================================================*/

add_action('wp_ajax_abc_book_slot', 'abc_ajax_book_slot');
add_action('wp_ajax_nopriv_abc_book_slot', 'abc_ajax_book_slot');
function abc_ajax_book_slot() {
    check_ajax_referer('abc_booking_nonce', 'nonce');

// 1) Honeypot fields (renamed to avoid triggering browser autofill)
$hp_fields = ['hp_one', 'hp_two', 'hp_three'];
foreach ($hp_fields as $f) {
if ( ! empty($_POST[$f] ?? '') ) {
    wp_send_json_error(['msg' => 'spam']);
}
}


// 2) Speed-trap
$min_delay = 4;
$ts = isset($_POST['hp_ts']) ? (int) $_POST['hp_ts'] : 0;
if ($ts && (time() - $ts) < $min_delay) {
    wp_send_json_error(['msg' => 'spam']);
}


    // Inputs

    $date    = isset($_POST['date']) ? sanitize_text_field($_POST['date']) : '';

    $time    = isset($_POST['time']) ? sanitize_text_field($_POST['time']) : '';

    $name    = isset($_POST['name']) ? sanitize_text_field($_POST['name']) : '';

    $email   = isset($_POST['email']) ? sanitize_email($_POST['email']) : '';

    $notes   = isset($_POST['notes']) ? wp_strip_all_tags((string)$_POST['notes']) : '';

    $consent = !empty($_POST['consent']);

$client_tz = isset($_POST['client_tz']) ? sanitize_text_field($_POST['client_tz']) : '';



    // Validate

    if (!$date || !$time || !$name || !$email || !$consent) {

        wp_send_json_error(['msg' => 'missing']);

    }

    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !preg_match('/^\d{2}:\d{2}$/', $time)) {

        wp_send_json_error(['msg' => 'bad_format']);

    }



// Build DateTime in SITE timezone

$tz = new DateTimeZone(abc_get_timezone());

try {

    $dt = new DateTime("$date $time:00", $tz);

    } catch (Exception $e) {

        wp_send_json_error(['msg' => 'bad_time']);

    }



    // Settings + manual block enforcement

    $s = abc_get_settings();

    if ( function_exists('abc_is_blocked_slot') && abc_is_blocked_slot($dt, $s) ) {

        wp_send_json_error(['msg' => 'blocked']);

    }



    // Lock exact slot (no buffer)

    $ms     = ((int) $dt->format('U')) * 1000;

    $locked = get_option('abc_booking_bookings', []);

    if (!is_array($locked)) $locked = [];



    if (!empty($locked[$ms])) {

        wp_send_json_error(['msg' => 'locked']);

    }



    $locked[$ms] = true;

    update_option('abc_booking_bookings', $locked, false);



    // Build booking record with meeting link
    $rec = [
        'id'        => uniqid('abc_', true),
        'ms'        => (int) $ms,
        'mins'      => (int) $s['slotMinutes'],
        'date'      => sanitize_text_field($date),
        'time'      => sanitize_text_field($time),
        'name'      => sanitize_text_field($name),
        'email'     => sanitize_email($email),
        'notes'     => wp_strip_all_tags((string) $notes),
        'client_tz' => $client_tz ? sanitize_text_field($client_tz) : '',
        'meet'      => abc_get_meet_link(),
        'status'    => 'confirmed',
    ];

    // Send confirmation email to user immediately
    if (function_exists('abc_email_user_confirm')) {
        abc_email_user_confirm($rec);
    }

    // Send notification email to admin (simple notification, no approve/decline)
    if (function_exists('abc_email_admin_notification')) {
        abc_email_admin_notification($rec);
    }

    // Done

    wp_send_json_success(['ok' => true]);

}



add_filter('script_loader_tag', function($tag, $handle, $src){

  if ($handle === 'abc-booking') {

    // Mark for Autoptimize/LiteSpeed to skip, and give it an id for debugging

    $tag = str_replace('<script ', '<script id="abc-booking-js" data-noptimize="1" ', $tag);

  }

  return $tag;

}, 10, 3);



/* ============================================================================

 * UTIL: Fallback wp_timezone() for older WP

	 * ==========================================================================*/

if (!function_exists('wp_timezone')) {

  function wp_timezone() {

    $timezone_string = get_option('timezone_string');

    if ($timezone_string) {
      return new DateTimeZone($timezone_string);
    }

    // Fallback to configured default timezone
    return new DateTimeZone(abc_get_timezone());
  }

}
