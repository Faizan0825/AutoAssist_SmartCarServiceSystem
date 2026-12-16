const s = (...pairs: [string, string][]) => pairs.map(([en, ur]) => ({ en, ur }));

/** Starting point for a new database; staff edit these in the admin portal. */
export const DEFAULT_CATEGORIES = [
  {
    key: 'ENGINE_DIAGNOSTIC', name: 'Engine', nameUr: 'انجن', icon: 'engine',
    symptoms: s(['Will not start', 'اسٹارٹ نہیں ہوتی'], ['Overheating', 'گرم ہو رہی ہے'], ['Strange noise', 'عجیب آواز'], ['Smoke', 'دھواں'], ['Loss of power', 'پک اپ کم ہے']),
  },
  {
    key: 'BRAKE_SERVICE', name: 'Brakes', nameUr: 'بریک', icon: 'brakes',
    symptoms: s(['Squeaking', 'چرچراہٹ'], ['Soft pedal', 'پیڈل نرم ہے'], ['Pulls to one side', 'ایک طرف کھینچتی ہے'], ['Brakes not working', 'بریک کام نہیں کرتی']),
  },
  {
    key: 'BATTERY_REPLACEMENT', name: 'Battery', nameUr: 'بیٹری', icon: 'battery',
    symptoms: s(['Battery is dead', 'بیٹری ختم ہے'], ['Needs a jump start', 'جمپ اسٹارٹ چاہیے'], ['Battery drains quickly', 'بیٹری جلدی ختم ہوتی ہے'], ['New battery needed', 'نئی بیٹری چاہیے']),
  },
  {
    key: 'AC_SERVICE', name: 'AC and cooling', nameUr: 'اے سی', icon: 'ac',
    symptoms: s(['Not cooling', 'ٹھنڈا نہیں کرتا'], ['Bad smell', 'بدبو'], ['No air', 'ہوا نہیں آتی'], ['Gas refill', 'گیس بھروانی ہے']),
  },
  {
    key: 'ROUTINE_MAINTENANCE', name: 'Oil and service', nameUr: 'آئل اور سروس', icon: 'oil',
    symptoms: s(['Oil change', 'آئل چینج'], ['Oil leak', 'آئل لیک'], ['Tuning', 'ٹیوننگ'], ['Full service', 'مکمل سروس']),
  },
  {
    key: 'WHEEL_ALIGNMENT', name: 'Tyres and wheels', nameUr: 'ٹائر', icon: 'tyre',
    symptoms: s(['Flat tyre', 'ٹائر پنکچر'], ['Vibration', 'تھرتھراہٹ'], ['Wheel alignment', 'ویل الائنمنٹ'], ['New tyres', 'نئے ٹائر']),
  },
  {
    key: 'ELECTRICAL', name: 'Electrical', nameUr: 'الیکٹریکل', icon: 'electrical',
    symptoms: s(['Lights not working', 'لائٹس کام نہیں کرتیں'], ['Power windows', 'پاور ونڈو'], ['Warning light', 'وارننگ لائٹ'], ['Burning smell', 'جلنے کی بو']),
  },
  {
    key: 'TRANSMISSION', name: 'Transmission', nameUr: 'گیئر', icon: 'gear',
    symptoms: s(['Gears slip', 'گیئر سلپ ہوتا ہے'], ['Hard to change gear', 'گیئر سخت لگتا ہے'], ['Clutch problem', 'کلچ کا مسئلہ'], ['Oil leak', 'آئل لیک']),
  },
  {
    key: 'DIAGNOSTICS', name: 'Diagnostics', nameUr: 'کمپیوٹر چیک اپ', icon: 'scan',
    symptoms: s(['Check engine light', 'چیک انجن لائٹ'], ['Computer scan', 'کمپیوٹر اسکین'], ['Inspection before buying', 'خریدنے سے پہلے معائنہ']),
  },
  {
    key: 'TOWING', name: 'Towing', nameUr: 'ٹوئنگ', icon: 'towing',
    symptoms: s(['Car cannot move', 'گاڑی چل نہیں سکتی'], ['Accident', 'حادثہ'], ['Move to a workshop', 'ورکشاپ تک لے جانا']),
  },
  {
    key: 'SUSPENSION', name: 'Suspension', nameUr: 'سسپنشن', icon: 'suspension',
    symptoms: s(['Knocking on speed breakers', 'اسپیڈ بریکر پر کھٹ کھٹ'], ['Noise over bumps', 'جھٹکوں پر آواز'], ['Car leans or wobbles', 'گاڑی ڈولتی ہے'], ['Shock absorbers', 'شاک ابزاربر']),
  },
  {
    key: 'BODY_WORK', name: 'Denting and painting', nameUr: 'ڈینٹنگ پینٹنگ', icon: 'body',
    symptoms: s(['Dent', 'ڈینٹ'], ['Scratches', 'خراشیں'], ['Bumper damage', 'بمپر خراب ہے'], ['Paint work', 'پینٹ کا کام']),
  },
  {
    key: 'EMERGENCY_ROADSIDE_ASSISTANCE', name: 'Roadside emergency', nameUr: 'ہنگامی مدد', icon: 'emergency', isEmergency: true,
    symptoms: s(['Breakdown', 'گاڑی بند ہو گئی'], ['Dead battery', 'بیٹری ختم'], ['Flat tyre', 'ٹائر پنکچر'], ['Out of fuel', 'ایندھن ختم'], ['Towing', 'ٹوئنگ'], ['Locked out', 'چابی اندر رہ گئی'], ['Other', 'دیگر']),
  },
  { key: 'OTHER', name: 'Other problem', nameUr: 'دیگر مسئلہ', icon: 'other', symptoms: [] },
].map((category, index) => ({ ...category, sortOrder: (index + 1) * 10 }));

export const DEFAULT_AREAS: { city: string; center: [number, number] }[] = [
  { city: 'Lahore', center: [74.3587, 31.5204] },
  { city: 'Karachi', center: [67.0011, 24.8607] },
  { city: 'Islamabad', center: [73.0479, 33.6844] },
  { city: 'Rawalpindi', center: [73.0651, 33.5651] },
  { city: 'Faisalabad', center: [73.135, 31.4504] },
  { city: 'Multan', center: [71.5249, 30.1575] },
  { city: 'Gujranwala', center: [74.187, 32.1877] },
  { city: 'Sialkot', center: [74.5229, 32.4945] },
  { city: 'Peshawar', center: [71.5249, 34.0151] },
  { city: 'Quetta', center: [66.9975, 30.1798] },
  { city: 'Hyderabad', center: [68.3578, 25.396] },
  { city: 'Bahawalpur', center: [71.6833, 29.3956] },
];
