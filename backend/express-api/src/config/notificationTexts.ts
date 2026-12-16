import { NotificationType } from '../models/notification.model.js';

interface NotificationText {
  type: NotificationType;
  en: [title: string, body: string];
  ur: [title: string, body: string];
}

/** Every automatic notification. Staff can replace the English text in the platform settings. */
export const NOTIFICATION_TEXTS = {
  newRequest: {
    type: 'NEW_REQUEST',
    en: ['New repair job', '{details}'],
    ur: ['مرمت کا نیا کام', '{details}'],
  },
  emergencyRequest: {
    type: 'EMERGENCY_DISPATCH',
    en: ['Roadside emergency', '{details}'],
    ur: ['سڑک پر ہنگامی مدد', '{details}'],
  },
  offerReceived: {
    type: 'BID_RECEIVED',
    en: ['New offer from a mechanic', '{name}: {price}, can arrive in {minutes} min.'],
    ur: ['مکینک کی نئی پیشکش', '{name}: {price}، {minutes} منٹ میں پہنچ سکتے ہیں۔'],
  },
  priceAccepted: {
    type: 'BID_RECEIVED',
    en: ['A mechanic accepts your price', '{name}: {price}, can arrive in {minutes} min.'],
    ur: ['مکینک نے آپ کی قیمت مان لی', '{name}: {price}، {minutes} منٹ میں پہنچ سکتے ہیں۔'],
  },
  offerChanged: {
    type: 'BID_RECEIVED',
    en: ['An offer was changed', '{name} now asks {price}.'],
    ur: ['پیشکش تبدیل ہو گئی', '{name} کی نئی قیمت {price} ہے۔'],
  },
  offerWithdrawn: {
    type: 'BID_RECEIVED',
    en: ['An offer was withdrawn', '{name} withdrew the offer.'],
    ur: ['پیشکش واپس لے لی گئی', '{name} نے پیشکش واپس لے لی۔'],
  },
  counterOffer: {
    type: 'COUNTER_OFFER',
    en: ['The customer suggests another price', '{car}: {price} instead of {oldPrice}.'],
    ur: ['گاہک نے دوسری قیمت تجویز کی', '{car}: {oldPrice} کی جگہ {price}۔'],
  },
  counterAccepted: {
    type: 'COUNTER_OFFER',
    en: ['Your price was accepted', '{name} agrees to {price}. Accept the offer to book.'],
    ur: ['آپ کی قیمت مان لی گئی', '{name} {price} پر راضی ہیں۔ بکنگ کے لیے پیشکش قبول کریں۔'],
  },
  counterDeclined: {
    type: 'COUNTER_OFFER',
    en: ['Your price was declined', '{name} stays at {price}.'],
    ur: ['آپ کی قیمت نہیں مانی گئی', '{name} کی قیمت {price} ہی ہے۔'],
  },
  offerDeclined: {
    type: 'BID_RECEIVED',
    en: ['Your offer was declined', '{car}: you can send a new offer while the request is open.'],
    ur: ['آپ کی پیشکش رد ہو گئی', '{car}: درخواست کھلی ہونے تک آپ نئی پیشکش بھیج سکتے ہیں۔'],
  },
  offerNotSelected: {
    type: 'BID_ACCEPTED',
    en: ['Another mechanic was chosen', '{car}: this job is no longer available.'],
    ur: ['دوسرا مکینک منتخب ہو گیا', '{car}: یہ کام اب دستیاب نہیں۔'],
  },
  jobWon: {
    type: 'BID_ACCEPTED',
    en: ['You got the job', '{car} for {price}. Confirm the booking now.'],
    ur: ['کام آپ کو مل گیا', '{car}، قیمت {price}۔ ابھی بکنگ کی تصدیق کریں۔'],
  },
  mechanicBooked: {
    type: 'BID_ACCEPTED',
    en: ['Mechanic booked', '{name} will repair your car for {price}.'],
    ur: ['مکینک بک ہو گیا', '{name} آپ کی گاڑی {price} میں ٹھیک کریں گے۔'],
  },
  requestExpired: {
    type: 'STATUS_UPDATED',
    en: ['Time for offers is over', '{car}: send the request again to get more offers.'],
    ur: ['پیشکشوں کا وقت ختم ہو گیا', '{car}: مزید پیشکشوں کے لیے درخواست دوبارہ بھیجیں۔'],
  },
  statusConfirmed: {
    type: 'STATUS_UPDATED',
    en: ['Booking confirmed', '{name} confirmed the booking.'],
    ur: ['بکنگ کی تصدیق ہو گئی', '{name} نے بکنگ کی تصدیق کر دی۔'],
  },
  statusEnRoute: {
    type: 'STATUS_UPDATED',
    en: ['The mechanic is on the way', 'You can follow {name} on the map.'],
    ur: ['مکینک راستے میں ہے', 'آپ {name} کو نقشے پر دیکھ سکتے ہیں۔'],
  },
  statusArrived: {
    type: 'STATUS_UPDATED',
    en: ['The mechanic has arrived', 'Give {name} your start code to begin.'],
    ur: ['مکینک پہنچ گیا', 'کام شروع کرنے کے لیے {name} کو اپنا کوڈ بتائیں۔'],
  },
  statusInspection: {
    type: 'STATUS_UPDATED',
    en: ['Inspection started', '{name} is checking your car.'],
    ur: ['معائنہ شروع ہو گیا', '{name} آپ کی گاڑی دیکھ رہے ہیں۔'],
  },
  statusInProgress: {
    type: 'STATUS_UPDATED',
    en: ['Repair started', '{name} has started the repair.'],
    ur: ['مرمت شروع ہو گئی', '{name} نے مرمت شروع کر دی ہے۔'],
  },
  statusCompleted: {
    type: 'STATUS_UPDATED',
    en: ['Repair finished', 'Please pay {price} and rate {name}.'],
    ur: ['مرمت مکمل ہو گئی', 'براہ کرم {price} ادا کریں اور {name} کو ریٹنگ دیں۔'],
  },
  bookingCancelled: {
    type: 'STATUS_UPDATED',
    en: ['Booking cancelled', '{car}: {reason}'],
    ur: ['بکنگ منسوخ ہو گئی', '{car}: {reason}'],
  },
  requestCancelled: {
    type: 'STATUS_UPDATED',
    en: ['Request cancelled', '{car}: the customer no longer needs this repair.'],
    ur: ['درخواست منسوخ ہو گئی', '{car}: گاہک کو اب اس مرمت کی ضرورت نہیں۔'],
  },
  disputeOpened: {
    type: 'SUPPORT',
    en: ['A problem was reported', '{car}: our support team will look at this booking.'],
    ur: ['مسئلے کی اطلاع دی گئی', '{car}: ہماری ٹیم اس بکنگ کو دیکھے گی۔'],
  },
  disputeSolved: {
    type: 'SUPPORT',
    en: ['Support has made a decision', '{car}: {reason}'],
    ur: ['سپورٹ نے فیصلہ کر دیا', '{car}: {reason}'],
  },
  revisionAsked: {
    type: 'PRICE_REVISION',
    en: ['Extra cost needs your approval', '{name} asks for {price} instead of {oldPrice}. Nothing changes unless you approve.'],
    ur: ['اضافی خرچ کے لیے آپ کی منظوری چاہیے', '{name} {oldPrice} کی جگہ {price} مانگ رہے ہیں۔ آپ کی منظوری کے بغیر کچھ نہیں بدلے گا۔'],
  },
  revisionApproved: {
    type: 'PRICE_REVISION',
    en: ['Extra cost approved', '{car}: the new price is {price}.'],
    ur: ['اضافی خرچ منظور ہو گیا', '{car}: نئی قیمت {price} ہے۔'],
  },
  revisionRejected: {
    type: 'PRICE_REVISION',
    en: ['Extra cost not approved', '{car}: the price stays {price}.'],
    ur: ['اضافی خرچ منظور نہیں ہوا', '{car}: قیمت {price} ہی رہے گی۔'],
  },
  paymentSent: {
    type: 'PAYMENT',
    en: ['Did you receive the cash?', 'The customer says {price} was paid. Please confirm.'],
    ur: ['کیا آپ کو رقم مل گئی؟', 'گاہک کے مطابق {price} ادا ہو گئے۔ براہ کرم تصدیق کریں۔'],
  },
  paymentConfirmed: {
    type: 'PAYMENT',
    en: ['Payment confirmed', '{price} for {car}. The invoice is ready.'],
    ur: ['ادائیگی کی تصدیق ہو گئی', '{car} کے لیے {price}۔ رسید تیار ہے۔'],
  },
  paymentNotReceived: {
    type: 'PAYMENT',
    en: ['Payment not received', '{name} has not received {price} yet.'],
    ur: ['رقم نہیں ملی', '{name} کو ابھی {price} نہیں ملے۔'],
  },
  refunded: {
    type: 'PAYMENT',
    en: ['Refund recorded', '{price} for {car}.'],
    ur: ['رقم کی واپسی درج ہو گئی', '{car} کے لیے {price}۔'],
  },
  mechanicApproved: {
    type: 'ACCOUNT',
    en: ['You are approved', 'You can now go online and send offers.'],
    ur: ['آپ کا اکاؤنٹ منظور ہو گیا', 'اب آپ آن لائن ہو کر پیشکشیں بھیج سکتے ہیں۔'],
  },
  mechanicRejected: {
    type: 'ACCOUNT',
    en: ['Your profile needs a change', '{reason}'],
    ur: ['آپ کی پروفائل میں تبدیلی چاہیے', '{reason}'],
  },
  ticketUpdated: {
    type: 'SUPPORT',
    en: ['Support answered', '{ticket}: {reason}'],
    ur: ['سپورٹ کا جواب', '{ticket}: {reason}'],
  },
  maintenanceDue: {
    type: 'REMINDER',
    en: ['{item} due', '{car}: {item} is due. Book a mechanic in AutoAssist to keep the car healthy.'],
    ur: ['{itemUr} کا وقت', '{car}: {itemUr} کا وقت ہو گیا ہے۔ گاڑی ٹھیک رکھنے کے لیے آٹو اسسٹ میں مکینک بک کریں۔'],
  },
  maintenanceOverdue: {
    type: 'REMINDER',
    en: ['{item} overdue', '{car}: {item} is overdue. A late service can cost more later.'],
    ur: ['{itemUr} میں دیر', '{car}: {itemUr} میں دیر ہو گئی ہے۔ دیر سے سروس بعد میں مہنگی پڑ سکتی ہے۔'],
  },
  warrantyClaimed: {
    type: 'STATUS_UPDATED',
    en: ['Warranty claim', 'The fault on {car} came back. Please contact the customer and fix it without charge.'],
    ur: ['وارنٹی کا دعویٰ', '{car} کی خرابی دوبارہ آ گئی ہے۔ کسٹمر سے رابطہ کریں اور مفت ٹھیک کریں۔'],
  },
  warrantyFixed: {
    type: 'STATUS_UPDATED',
    en: ['Warranty repair done', '{name} fixed {car} again without charge.'],
    ur: ['وارنٹی کی مرمت ہو گئی', '{name} نے {car} دوبارہ مفت ٹھیک کر دی۔'],
  },
  warrantyRejected: {
    type: 'STATUS_UPDATED',
    en: ['Warranty claim not accepted', '{reason}'],
    ur: ['وارنٹی کا دعویٰ قبول نہیں ہوا', '{reason}'],
  },
  chatMessage: {
    type: 'CHAT_MESSAGE',
    en: ['{name}', '{text}'],
    ur: ['{name}', '{text}'],
  },
} satisfies Record<string, NotificationText>;

export type NotificationKey = keyof typeof NOTIFICATION_TEXTS;
