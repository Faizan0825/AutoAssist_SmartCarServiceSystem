/** Starting rules of the car check. Staff can change and add rules; a mechanic should review them. */
export const DIAGNOSIS_RULES = [
  {
    symptomTags: ["engine won't start", "no crank", "won't turn over", "car won't start"],
    question: "Does the engine crank but fail to start, or is there no crank at all?",
    possibleCauses: [
      "Dead or discharged battery",
      "Faulty starter motor or solenoid",
      "Fuel delivery problem (empty tank, bad fuel pump, clogged filter)",
      "Ignition system failure (bad spark plugs, ignition coil, or switch)"
    ],
    severity: "HIGH",
    recommendedAction: "Do not force-start the engine. Check battery voltage first. Have the vehicle inspected by a certified mechanic before attempting further starts.",
    serviceCategory: "ENGINE_DIAGNOSTIC",
    isActive: true,
  },
  {
    symptomTags: ["brakes squeaking", "squealing brakes", "brake noise", "grinding brakes", "brakes squeal"],
    question: "Do you hear squealing or grinding when you apply the brakes?",
    possibleCauses: [
      "Worn brake pads (wear indicator contacting rotor)",
      "Glazed or warped brake rotors",
      "Loose or missing brake hardware",
      "Debris caught between pad and rotor"
    ],
    severity: "HIGH",
    recommendedAction: "Avoid hard braking until inspected. Worn pads can damage rotors significantly, increasing repair costs. Schedule brake inspection as soon as possible.",
    serviceCategory: "BRAKE_SERVICE",
    isActive: true,
  },
  {
    symptomTags: ["overheating", "temperature warning", "steam from hood", "engine hot", "coolant warning"],
    question: "Is the temperature gauge in the red zone or is steam coming from the engine bay?",
    possibleCauses: [
      "Low coolant level or coolant leak",
      "Faulty thermostat stuck closed",
      "Failed water pump",
      "Blocked radiator or cooling fan failure",
      "Head gasket failure (severe)"
    ],
    severity: "CRITICAL",
    recommendedAction: "STOP DRIVING IMMEDIATELY. Turn off the engine and allow it to cool for at least 30 minutes. Do not open the radiator cap while hot. Continuing to drive an overheating engine can cause catastrophic engine damage. Call for towing assistance.",
    serviceCategory: "ENGINE_DIAGNOSTIC",
    isActive: true,
  },
  {
    symptomTags: ["battery draining", "dead battery", "battery dies", "won't start battery", "battery weak"],
    question: "Does the battery frequently die or lose charge quickly?",
    possibleCauses: [
      "Battery reaching end of service life (3-5 years typical)",
      "Alternator not charging the battery properly",
      "Parasitic electrical drain when vehicle is off",
      "Loose or corroded battery terminals"
    ],
    severity: "MEDIUM",
    recommendedAction: "Have the battery and charging system tested. A load test can confirm battery health. If the alternator is faulty, the battery will not charge while driving.",
    serviceCategory: "BATTERY_REPLACEMENT",
    isActive: true,
  },
  {
    symptomTags: ["ac not cooling", "no cold air", "ac warm", "air conditioning not working", "ac blowing hot"],
    question: "Is the air conditioner running but blowing warm air?",
    possibleCauses: [
      "Low refrigerant due to a leak in the AC system",
      "Faulty compressor or compressor clutch",
      "Blocked or dirty condenser",
      "Faulty expansion valve or orifice tube"
    ],
    severity: "LOW",
    recommendedAction: "Schedule an AC system inspection. A refrigerant recharge may be needed, but if there is a leak, it must be found and repaired first. Adding refrigerant to a leaking system is a temporary measure only.",
    serviceCategory: "AC_SERVICE",
    isActive: true,
  },
  {
    symptomTags: ["check engine light", "engine warning light", "cel on", "engine warning", "malfunction indicator"],
    question: "Is the check engine light (malfunction indicator lamp) illuminated?",
    possibleCauses: [
      "Loose or faulty gas cap (evaporative emission leak)",
      "Oxygen sensor failure",
      "Catalytic converter degradation",
      "Mass airflow sensor or throttle body issue",
      "Spark plug or ignition coil failure"
    ],
    severity: "HIGH",
    recommendedAction: "Have the vehicle scanned for diagnostic trouble codes (DTCs) immediately. If the light is flashing/blinking, reduce speed and avoid heavy acceleration — a flashing CEL indicates an active misfire that can damage the catalytic converter.",
    serviceCategory: "ENGINE_DIAGNOSTIC",
    isActive: true,
  },
  {
    symptomTags: ["rough idle", "misfiring", "engine shaking", "engine stuttering", "rough running"],
    question: "Does the engine shake, stutter, or run unevenly at idle or while driving?",
    possibleCauses: [
      "Worn or fouled spark plugs",
      "Faulty ignition coil(s)",
      "Dirty or failing fuel injectors",
      "Vacuum leak affecting air/fuel mixture",
      "Low compression in one or more cylinders"
    ],
    severity: "MEDIUM",
    recommendedAction: "Schedule a full tune-up and engine diagnostic. Misfires can damage the catalytic converter over time. Avoid high-speed driving until the cause is identified.",
    serviceCategory: "ENGINE_DIAGNOSTIC",
    isActive: true,
  },
  {
    symptomTags: ["oil leak", "oil spot", "burning oil smell", "oil on driveway", "low oil warning"],
    question: "Do you see oil spots under the car or smell burning oil?",
    possibleCauses: [
      "Worn valve cover gasket",
      "Oil pan gasket or drain plug seal failure",
      "Crankshaft or camshaft seal leak",
      "Loose or over-tightened oil filter",
      "Cracked engine block or head (rare, severe)"
    ],
    severity: "HIGH",
    recommendedAction: "Check oil level immediately using the dipstick. Do not drive with low oil — engine damage can occur within minutes. Have the source of the leak identified and repaired promptly.",
    serviceCategory: "ROUTINE_MAINTENANCE",
    isActive: true,
  },
  {
    symptomTags: ["steering pulling", "car drifts", "uneven tire wear", "vehicle pulls left", "vehicle pulls right"],
    question: "Does the car pull to one side while driving on a straight, level road?",
    possibleCauses: [
      "Wheels out of alignment",
      "Uneven tire pressure between left and right",
      "Uneven tire wear or mismatched tires",
      "Brake caliper dragging on one side",
      "Worn or damaged suspension components"
    ],
    severity: "MEDIUM",
    recommendedAction: "Check and equalize tire pressures first. If the problem persists, schedule a 4-wheel alignment check. Driving with misaligned wheels causes rapid tire wear and can affect handling safety.",
    serviceCategory: "WHEEL_ALIGNMENT",
    isActive: true,
  },
  {
    symptomTags: ["vibration", "shaking at speed", "wobble", "steering wheel shakes", "car shakes highway"],
    question: "Do you feel vibration or shaking, especially at highway speeds?",
    possibleCauses: [
      "Wheel imbalance (needs wheel balancing)",
      "Bent wheel rim",
      "Loose or worn wheel hub bearings",
      "Damaged or separated tire tread",
      "Worn CV axle or driveshaft"
    ],
    severity: "MEDIUM",
    recommendedAction: "Have wheels balanced and tires inspected first. High-speed vibration affects vehicle control and can be a safety hazard. If vibration is severe, reduce speed and schedule inspection immediately.",
    serviceCategory: "WHEEL_ALIGNMENT",
    isActive: true,
  },
  {
    symptomTags: ["brake failure", "brakes not working", "brakes fail", "soft brake pedal", "soft pedal", "no brakes"],
    question: "Does the brake pedal feel soft, sink to the floor or fail to stop the car?",
    possibleCauses: [
      "Brake fluid leak or very low brake fluid",
      "Air in the brake lines",
      "Failing brake master cylinder",
      "Severely worn brake pads or shoes"
    ],
    severity: "CRITICAL",
    recommendedAction: "Do not drive the car. Ask for a mechanic to come to you or have the car towed.",
    serviceCategory: "BRAKE_SERVICE",
    isActive: true,
  },
  {
    symptomTags: ["engine knock", "knocking noise", "knocking sound", "engine pinging", "engine ticking"],
    question: "Do you hear knocking or pinging from the engine, especially when accelerating?",
    possibleCauses: [
      "Low or old engine oil",
      "Fuel with a lower octane rating than the engine needs",
      "Wrong or worn spark plugs",
      "Worn rod or main bearings (severe)"
    ],
    severity: "HIGH",
    recommendedAction: "Check the engine oil level, avoid hard acceleration and have the engine inspected soon.",
    serviceCategory: "ENGINE_DIAGNOSTIC",
    isActive: true,
  },
  {
    symptomTags: ["smoke from engine", "engine smoke", "smoke from exhaust", "white smoke", "black smoke", "blue smoke", "smoke"],
    question: "Is smoke coming from the engine bay or the exhaust, and what colour is it?",
    possibleCauses: [
      "Oil or fluid leaking onto hot engine parts",
      "Coolant burning in the engine, for example a head gasket failure",
      "Engine burning oil because of worn seals or piston rings",
      "Too much fuel in the mixture"
    ],
    severity: "CRITICAL",
    recommendedAction: "Stop in a safe place and switch the engine off. If there are flames or a burning smell, move away and call Rescue 1122.",
    serviceCategory: "ENGINE_DIAGNOSTIC",
    isActive: true,
  },
  {
    symptomTags: ["suspension noise", "clunking noise", "noise over bumps", "bouncy ride", "rattling suspension"],
    question: "Do you hear clunks or rattles from the wheels when driving over bumps?",
    possibleCauses: [
      "Worn shock absorbers or struts",
      "Worn suspension bushes or ball joints",
      "Loose or broken stabiliser links",
      "Broken or sagging spring"
    ],
    severity: "MEDIUM",
    recommendedAction: "Drive slowly over rough roads and have the suspension inspected.",
    serviceCategory: "WHEEL_ALIGNMENT",
    isActive: true,
  },
  {
    symptomTags: ["oil change", "engine oil old", "service due"],
    question: "Is an oil change or routine service due?",
    possibleCauses: ["Engine oil and filter have reached their service interval"],
    severity: "LOW",
    recommendedAction: "Book an oil and filter change at the interval in your owner's manual.",
    serviceCategory: "ROUTINE_MAINTENANCE",
    isActive: true,
  },
];
