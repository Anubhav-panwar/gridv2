# Backend issues and blockers

- This account could not start the WAMP Windows service. MySQL was instead launched directly with its existing WAMP configuration; it is a process, not a running Windows service.
- The catalog's status is `proposed-not-implemented` even though generated controllers and workflow code exist. Several workflow branches return `NotImplementedException`; dispatch may implement some of those paths earlier, so assess each route independently.
- `/today` currently computes its date from the organisation timezone and does not use the documented date filter in the inspected implementation.
- No backend source was changed. Session cookie behavior across Expo Go restarts and real devices has not been verified.
- The notifications list goes through generic record access, which returns all organisation notifications to Admin; the declared `unreadOnly` query is not applied by the generic filter. The mobile client filters recipient IDs for display but cannot prevent the broader server response from being transmitted to an Admin.
