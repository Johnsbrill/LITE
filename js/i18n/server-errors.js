// Maps known backend/error messages to translation keys so errors appear in the user's language.
// Pure data (no imports) so verification scripts can reuse it.
// [regex source, i18n key]; capture groups become {a} and {b}.
export const SERVER_ERRORS = [
  ['^You cannot delete your own master account\\.$', 'srv.noSelfDelete'], ['^Choose a supported currency\\.$', 'srv.currency'], ['^This organizer account has been deleted\\.$', 'srv.orgDeleted'],
  ['^Please sign in\\.$', 'srv.signin'],
  ['^You are not allowed to do this\\.$', 'srv.forbidden'], ['^This is not your event\\.$', 'srv.forbidden'], ['^You do not own this event\\.$', 'srv.forbidden'],
  ['^Your organizer account is not approved\\.$', 'srv.notApproved'], ['^Your organizer account is not active\\.$', 'srv.notApproved'], ['^This account cannot be registered as an organizer\\.$', 'srv.cannotRegister'],
  ['^Too many attempts\\. Please wait a few minutes and try again\\.$', 'srv.rate'], ['^Something went wrong\\. Please try again\\.$', 'srv.generic'],
  ['^Booking not found\\. Check the reference and phone number\\.$', 'srv.bookingNotFound'], ['^Booking not found\\.$', 'srv.bookingNotFound'],
  ['^Event not found\\.$', 'srv.eventNotFound'], ['^Organizer not found\\.$', 'srv.orgNotFound'], ['^Payment not found\\.$', 'srv.paymentNotFound'], ['^Ticket category not found\\.$', 'srv.categoryNotFound'],
  ['^Could not create the booking\\. Try again\\.$', 'srv.tryAgain'], ['^Could not reserve a unique web address\\. Try again\\.$', 'srv.tryAgain'], ['^Could not create the link\\. Try again\\.$', 'srv.tryAgain'],
  ['^This email already has a LITE account\\. Use a different email for the Event Admin\\.$', 'srv.adminEmailTaken'],
  ['^This event type already exists\\. Choose it from the list\\.$', 'err.typeExists'],
  ['^This payment message was already submitted\\.$', 'srv.smsUsed'],
  ['^Only activated websites can be suspended or reactivated\\.$', 'srv.onlyActivated'],
  ['^Sales for this ticket have closed\\.$', 'srv.salesClosed'], ['^Sales for this ticket have not started yet\\.$', 'srv.salesNotStarted'],
  ['^The activation fee has not been configured by the platform yet\\.$', 'act.notConfigured'],
  ['^The event is not active\\.$', 'srv.eventNotActive'], ['^Ticket sales are not available for this event\\.$', 'srv.salesUnavailable'],
  ['^This booking expired\\. Please make a new booking\\.$', 'srv.bookingExpired'], ['^This booking is no longer waiting for payment\\.$', 'srv.notWaiting'],
  ['^This event does not need an activation payment right now\\.$', 'srv.noActivationNeeded'], ['^This event has ended\\.$', 'srv.eventEnded'], ['^Ticket sales are paused by the organizer\\.$', 'srv.salesPaused'],
  ['^Limit is (.+) tickets per customer for this category \\(you already hold (.+)\\)\\.$', 'srv.customerLimit'], ['^You can buy at most (.+) tickets per booking\\.$', 'srv.bookingLimit'],
  ['^This booking is already (.+)\\.$', 'srv.alreadyDone'], ['^This payment is already (.+)\\.$', 'srv.alreadyDone'],
  ['^This ticket category is sold out\\.$', 'srv.soldOut'], ['^Only (.+) ticket\\(s\\) left in this category\\.$', 'srv.fewLeft'],
  ['^Decision must be APPROVE or REJECT\\.$', 'srv.invalid'], ['^Invalid status\\.$', 'srv.invalid'], ['^Nothing to update\\.$', 'srv.invalid'],
];
