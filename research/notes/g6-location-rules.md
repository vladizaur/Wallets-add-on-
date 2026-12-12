# Raw notes: G6 location rules (helper read official docs 2026-12-12; Apple via DocC JSON behind the pages; Google guide "Last updated 2026-11-19 UTC")

## Apple
- https://developer.apple.com/documentation/walletpasses/showing-a-pass-on-the-lock-screen
  - "A pass can be relevant on a date, at a location, or both."
  - "Provide relevant locations for a pass by adding the `locations` array to [Pass]. Each location includes optional text with an explanation of why the pass is relevant. Coupons, store cards, and generic passes must provide locations if you added any other type of relevance information to the pass object."
  - "The system displays the pass on the lock screen if both the date and any location matches. Passes with no locations display on the relevant date. Similarly, passes with no relevant date display when one of the locations matches."
  - "A pass can have only 10 relevant locations."
  - "Test your pass relevancy settings on a device. Simulator doesn't show passes on the lock screen."
  - beacons: "Add up to ten different UUIDs for iBeacons to the `beacons` array"
- https://developer.apple.com/documentation/walletpasses/pass
  - locations: "An array of up to 10 objects that represent geographic locations the system uses to show a relevant pass."
  - maxDistance: "The maximum distance, in meters, from a location in the `locations` array at which the pass is relevant. The system uses the smaller of this distance or the default distance."
  - relevantDate deprecated -> relevantDates.
- https://developer.apple.com/documentation/walletpasses/pass/locations-data.dictionary : latitude, longitude (required), altitude, relevantText: "The text to display on the lock screen when the pass is relevant."
- changeMessage https://developer.apple.com/documentation/walletpasses/passfieldcontent ; updates https://developer.apple.com/documentation/walletpasses/adding-a-web-service-to-update-passes
- Not in docs: numeric default distance per style; any iOS 17/18/26 removal. User toggle "Suggest on Lock Screen" https://support.apple.com/guide/iphone/use-passes-cards-and-keys-iphe7aa3336/ios (search summary only).

## Google
- https://developers.google.com/wallet/reference/rest/v1/loyaltyclass and /loyaltyobject
  - "locations[] (deprecated) ... Note: This field is currently not supported to trigger geo notifications."
  - "merchantLocations[] ... There is a maximum of ten on the class. ... These locations will trigger a notification when a user enters within a Google-set radius of the point. This field replaces the deprecated LatLongPoints."
- https://developers.google.com/wallet/retail/loyalty-cards/use-cases/trigger-push-notifications
  - "Nearby Notifications: This feature will show users who have enabled notifications and granted precise, always on location access to the Google Wallet app a push notification reminding them that they have saved a pass relevant to their current location."
  - "Google decides how close a user needs to be and how long they need to stay in the area before the notification is sent. Google also controls the text of the notification."
  - TEXT_AND_NOTIFY message: "You may send a maximum of 3 messages that trigger a push notification in a 24 hour period."
  - notifyPreference notifyOnUpdate on loyaltyPoints.balance etc.: "You may send a maximum of 3 updates that trigger a push notification in a 24 hour period."
