/// Data returned by the Express API, reduced to what the app shows.
library;

typedef Json = Map<String, dynamic>;

String idOf(dynamic value) => value is Map ? '${value['_id'] ?? value['id'] ?? ''}' : '${value ?? ''}';
Json? _object(dynamic value) => value is Map ? Json.from(value) : null;
DateTime? _date(dynamic value) => value is String ? DateTime.tryParse(value)?.toLocal() : null;
List<String> _strings(dynamic value) => value is List ? value.map((e) => '$e').toList() : const [];
List<Json> _objects(dynamic value) => value is List ? value.whereType<Map>().map((e) => Json.from(e)).toList() : const [];
num _num(dynamic value, [num fallback = 0]) => value is num ? value : fallback;

class AppUser {
  final String id;
  final String name;
  final String email;
  final String phone;
  final String role;
  final String? avatarId;
  final String workshopName;
  final String address;
  final String bio;
  final String workMode;
  final List<String> specializations;
  final List<String> serviceCategories;
  final List<String> mutedNotifications;
  final double rating;
  final int reviewCount;
  final int experienceYears;
  final int completedJobs;
  final int serviceRadiusKm;
  final bool isApproved;
  final bool isAvailable;
  final bool emailVerified;
  final bool phoneVerified;
  final String verificationStatus;
  final String verificationNote;
  final String language;
  final bool deletionRequested;
  final double? lat;
  final double? lng;
  final DateTime? since;

  AppUser.fromJson(Json json)
      : id = idOf(json),
        name = json['name'] ?? '',
        email = json['email'] ?? '',
        phone = json['phone'] ?? '',
        role = json['role'] ?? 'CUSTOMER',
        avatarId = json['avatarId'] == null ? null : idOf(json['avatarId']),
        workshopName = json['workshopName'] ?? '',
        address = json['address'] ?? '',
        bio = json['bio'] ?? '',
        workMode = json['workMode'] ?? 'BOTH',
        specializations = _strings(json['specializations']),
        serviceCategories = _strings(json['serviceCategories']),
        mutedNotifications = _strings(json['mutedNotifications']),
        rating = _num(json['avgRating']).toDouble(),
        reviewCount = _num(json['totalReviews']).toInt(),
        experienceYears = _num(json['experienceYears']).toInt(),
        completedJobs = _num(json['completedJobs']).toInt(),
        serviceRadiusKm = _num(json['serviceRadiusKm'], 25).toInt(),
        isApproved = json['isApproved'] ?? false,
        isAvailable = json['isAvailable'] ?? false,
        emailVerified = json['emailVerified'] ?? false,
        phoneVerified = json['phoneVerified'] ?? false,
        verificationStatus = json['verificationStatus'] ?? 'UNSUBMITTED',
        verificationNote = json['verificationNote'] ?? '',
        language = json['language'] ?? 'en',
        deletionRequested = json['deletionRequestedAt'] != null,
        lat = _coordinates(json['location'])?.$2,
        lng = _coordinates(json['location'])?.$1,
        since = _date(json['createdAt']);

  bool get isMechanic => role == 'MECHANIC';
  bool get isCustomer => role == 'CUSTOMER';
}

(double, double)? _coordinates(dynamic value) {
  final list = _object(value)?['coordinates'] ?? (value is List ? value : null);
  return list is List && list.length == 2 ? ((list[0] as num).toDouble(), (list[1] as num).toDouble()) : null;
}

class Vehicle {
  final String id;
  final String make;
  final String model;
  final int? year;
  final String plate;
  final String fuel;
  final String transmission;
  final int mileage;
  final bool isDefault;
  final String? photoId;

  Vehicle.fromJson(Json json)
      : id = idOf(json),
        make = json['make'] ?? '',
        model = json['model'] ?? '',
        year = (json['year'] as num?)?.toInt(),
        plate = json['licensePlate'] ?? '',
        fuel = json['fuelType'] ?? 'PETROL',
        transmission = json['transmission'] ?? '',
        mileage = _num(json['mileage']).toInt(),
        isDefault = json['isDefault'] ?? false,
        photoId = json['photoId'] == null ? null : idOf(json['photoId']);

  String get name => '${year ?? ''} $make $model'.trim();
}

class PriceRevision {
  final String id;
  final String status;
  final num labour;
  final num parts;
  final String reason;
  final num previousTotal;
  final num newTotal;
  final List<String> photoIds;

  PriceRevision.fromJson(Json json)
      : id = idOf(json),
        status = json['status'] ?? 'PENDING',
        labour = _num(json['laborCost']),
        parts = _num(json['partsCost']),
        reason = json['reason'] ?? '',
        previousTotal = _num(json['previousTotal']),
        newTotal = _num(json['newTotal']),
        photoIds = _strings(json['photoIds']);

  bool get isPending => status == 'PENDING';
}

class RepairRequest {
  final Json raw;
  final String id;
  final String number;
  final String status;
  final String category;
  final String description;
  final String address;
  final String area;
  final String landmark;
  final String? carStarts;
  final bool? canDrive;
  final String? contactPhone;
  final num? price;
  final num? originalPrice;
  final num? agreedPrice;
  final num? serviceFee;
  final bool isEmergency;
  final bool isRestricted;
  final DateTime? createdAt;
  final DateTime? expiresAt;
  final DateTime? scheduledDate;
  final String? problemStarted;
  final List<String> photos;
  final List<String> attachmentIds;
  final List<String> beforePhotoIds;
  final List<String> afterPhotoIds;
  final List<PriceRevision> revisions;
  final List<Json> history;
  final double? lat;
  final double? lng;
  final double? mechanicLat;
  final double? mechanicLng;
  final num? distanceKm;
  final String carName;
  final String? startCode;
  final String cancelReason;
  final int offersCount;
  final bool feedbackGiven;
  final Vehicle? vehicle;
  final AppUser? customer;
  final AppUser? mechanic;
  final Payment? payment;
  final Json? review;
  final int eligibleMechanics;
  final int mechanicsNotified;
  final num? searchRadiusKm;
  final bool isUrgent;

  /// What customers nearby usually paid, and the lowest price a mechanic may offer. Null without enough paid repairs.
  final num? usualLow;
  final num? usualHigh;
  final num? minOffer;

  RepairRequest.fromJson(Json json)
      : raw = json,
        id = idOf(json),
        number = json['requestNumber'] ?? '',
        status = json['status'] ?? 'OPEN',
        category = json['serviceCategory'] ?? '',
        description = json['description'] ?? '',
        address = json['address'] ?? '',
        area = json['area'] ?? '',
        landmark = json['landmark'] ?? '',
        carStarts = json['carStarts'],
        canDrive = json['canDrive'],
        contactPhone = json['contactPhone'] ?? _object(json['customerId'])?['phone'],
        price = json['offeredBudget'],
        usualLow = _object(json['priceGuide'])?['low'],
        usualHigh = _object(json['priceGuide'])?['high'],
        minOffer = _object(json['priceGuide'])?['minOffer'],
        originalPrice = json['originalPrice'],
        agreedPrice = json['agreedPrice'],
        serviceFee = json['serviceFee'],
        isEmergency = json['isEmergency'] ?? false,
        isRestricted = json['isRestricted'] ?? false,
        createdAt = _date(json['createdAt']),
        expiresAt = _date(json['expiresAt']),
        scheduledDate = _date(json['scheduledDate']),
        problemStarted = json['problemStarted'],
        photos = _strings(json['mediaUrls']),
        attachmentIds = _strings(json['attachmentIds']),
        beforePhotoIds = _strings(json['beforePhotoIds']),
        afterPhotoIds = _strings(json['afterPhotoIds']),
        revisions = _objects(json['priceRevisions']).map(PriceRevision.fromJson).toList(),
        history = _objects(json['statusHistory']),
        lat = _coordinates(json['location'])?.$2,
        lng = _coordinates(json['location'])?.$1,
        mechanicLat = _coordinates(json['mechanicLocation'])?.$2,
        mechanicLng = _coordinates(json['mechanicLocation'])?.$1,
        distanceKm = json['distanceKm'],
        carName = (json['carModelName'] as String?)?.isNotEmpty == true
            ? json['carModelName']
            : _object(json['vehicleId']) == null
                ? 'Car'
                : Vehicle.fromJson(_object(json['vehicleId'])!).name,
        startCode = json['startCode'],
        cancelReason = json['cancelReason'] ?? '',
        offersCount = _num(json['offersCount']).toInt(),
        feedbackGiven = json['feedbackGiven'] ?? false,
        vehicle = _object(json['vehicleId']) == null ? null : Vehicle.fromJson(_object(json['vehicleId'])!),
        customer = _object(json['customerId']) == null ? null : AppUser.fromJson(_object(json['customerId'])!),
        mechanic =
            _object(json['assignedMechanicId']) == null ? null : AppUser.fromJson(_object(json['assignedMechanicId'])!),
        payment = _object(json['payment']) == null ? null : Payment.fromJson(_object(json['payment'])!),
        review = _object(json['review']),
        eligibleMechanics = _num(json['eligibleMechanicsCount']).toInt(),
        mechanicsNotified = _num(json['mechanicsNotified']).toInt(),
        searchRadiusKm = json['maxRadiusKm'],
        isUrgent = json['urgency'] == 'URGENT';

  static const workStatuses = ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION', 'IN_PROGRESS'];
  static const steps = ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'];

  bool get isOpen => status == 'OPEN' || status == 'BIDDING';
  bool get isWorking => workStatuses.contains(status);
  bool get isActive => isOpen || isWorking || status == 'COMPLETED' || status == 'DISPUTED';
  bool get isExpired => status == 'EXPIRED' || (isOpen && expiresAt != null && expiresAt!.isBefore(DateTime.now()));
  PriceRevision? get pendingRevision => revisions.where((r) => r.isPending).firstOrNull;

  /// GPS position if the customer shared it, otherwise the typed address.
  String get mapQuery => lat != null ? '$lat,$lng' : address;
}

class Payment {
  final String id;
  final String invoiceNumber;
  final num labour;
  final num parts;
  final num inspection;
  final num extra;
  final num serviceFee;
  final num discount;
  final num total;
  final num commission;
  final num commissionPercent;
  final num mechanicNet;
  final String status;
  final String? method;
  final DateTime? createdAt;
  final DateTime? paidAt;
  final num? refund;
  final String requestId;
  final String carName;
  final String requestNumber;
  final String otherName;

  Payment.fromJson(Json json)
      : id = idOf(json),
        invoiceNumber = json['invoiceNumber'] ?? '',
        labour = _num(json['laborCost']),
        parts = _num(json['partsCost']),
        inspection = _num(json['inspectionFee']),
        extra = _num(json['additionalCost']),
        serviceFee = _num(json['serviceFee']),
        discount = _num(json['discount']),
        total = _num(json['total']),
        commission = _num(json['commission']),
        commissionPercent = _num(json['commissionPercent']),
        mechanicNet = _num(json['mechanicNet']),
        status = json['status'] ?? 'PENDING',
        method = json['method'],
        createdAt = _date(json['createdAt']),
        paidAt = _date(json['paidAt']),
        refund = _object(json['refund'])?['amount'],
        requestId = idOf(json['requestId']),
        carName = _object(json['requestId'])?['carModelName'] ?? '',
        requestNumber = _object(json['requestId'])?['requestNumber'] ?? '',
        otherName = _object(json['mechanicId'])?['name'] ?? '';

  bool get isPaid => status == 'PAID' || status == 'REFUNDED';
}

class Earnings {
  final Map<String, Json> periods;
  final num pending;
  final num commissionDue;
  final List<Payment> transactions;

  Earnings.fromJson(Json json)
      : periods = {
          for (final key in ['today', 'week', 'month', 'all']) key: _object(json[key]) ?? {},
        },
        pending = _num(json['pending']),
        commissionDue = _num(json['commissionDue']),
        transactions = _objects(json['transactions']).map(Payment.fromJson).toList();
}

class Offer {
  final String id;
  final String status;
  final num total;
  final num labour;
  final num parts;
  final num inspection;
  final bool partsIncluded;
  final int arrivalMinutes;
  final int repairMinutes;
  final bool acceptedCustomerPrice;
  final String note;
  final String label;
  final String priceCheck;
  final num score;
  final num? distanceKm;
  final num? counterAmount;
  final String counterNote;
  final List<Json> negotiation;
  final AppUser? mechanic;
  final String requestId;
  final RepairRequest? request;

  Offer.fromJson(Json json)
      : id = idOf(json),
        status = json['status'] ?? 'PENDING',
        total = _num(json['totalCost']),
        labour = _num(json['laborCost']),
        parts = _num(json['partsCost']),
        inspection = _num(json['inspectionFee']),
        partsIncluded = json['partsIncluded'] ?? true,
        arrivalMinutes = _num(json['estimatedArrivalMinutes']).toInt(),
        repairMinutes = _num(json['estimatedCompletionMinutes'], 60).toInt(),
        acceptedCustomerPrice = json['acceptedCustomerBudget'] ?? false,
        note = json['note'] ?? '',
        label = json['recommendationLabel'] ?? '',
        priceCheck = json['priceCheck'] ?? '',
        score = _num(json['score']),
        distanceKm = json['distanceKm'],
        counterAmount = json['counterAmount'],
        counterNote = json['counterNote'] ?? '',
        negotiation = _objects(json['negotiation']),
        mechanic = _object(json['mechanicId']) == null ? null : AppUser.fromJson(_object(json['mechanicId'])!),
        requestId = idOf(json['requestId']),
        request = _object(json['requestId']) == null ? null : RepairRequest.fromJson(_object(json['requestId'])!);

  bool get isPending => status == 'PENDING';
}

class Review {
  final String customerName;
  final int rating;
  final String comment;
  final DateTime? at;

  Review.fromJson(Json json)
      : customerName = _object(json['customerId'])?['name'] ?? 'Customer',
        rating = _num(json['rating']).toInt(),
        comment = json['comment'] ?? '',
        at = _date(json['createdAt']);
}

class AppNotification {
  final String id;
  final String title;
  final String body;
  final String type;
  final Json data;
  final bool isRead;
  final DateTime? at;

  AppNotification.fromJson(Json json)
      : id = idOf(json),
        title = json['title'] ?? '',
        body = json['body'] ?? '',
        type = json['type'] ?? 'GENERAL',
        data = _object(json['data']) ?? {},
        isRead = json['isRead'] ?? false,
        at = _date(json['createdAt']);
}

class ChatMessage {
  final String id;
  final String conversationId;
  final String text;
  final String? fileId;
  final (double, double)? position;
  final String senderId;
  final String senderName;
  final String receiverId;
  final String receiverName;
  final bool isRead;
  final DateTime? sentAt;
  final int unread;
  final Json? request;

  ChatMessage.fromJson(Json json)
      : id = idOf(json),
        conversationId = json['conversationId'] ?? '',
        text = json['text'] ?? '',
        fileId = json['fileId'] == null ? null : idOf(json['fileId']),
        position = _coordinates(json['coordinates']),
        senderId = idOf(json['senderId']),
        senderName = _object(json['senderId'])?['name'] ?? '',
        receiverId = idOf(json['receiverId']),
        receiverName = _object(json['receiverId'])?['name'] ?? '',
        isRead = json['isRead'] ?? false,
        sentAt = _date(json['createdAt']),
        unread = _num(json['unread']).toInt(),
        request = _object(json['request']);
}
