/// Data returned by the Express API, reduced to what the app shows.
library;

typedef Json = Map<String, dynamic>;

String _id(dynamic value) => value is Map ? '${value['_id'] ?? value['id'] ?? ''}' : '${value ?? ''}';
Json? _object(dynamic value) => value is Map ? Json.from(value) : null;
DateTime? _date(dynamic value) => value is String ? DateTime.tryParse(value)?.toLocal() : null;

class AppUser {
  final String id;
  final String name;
  final String email;
  final String phone;
  final String role;
  final String workshopName;
  final String address;
  final String bio;
  final List<String> specializations;
  final double rating;
  final int reviewCount;
  final int experienceYears;
  final int completedJobs;
  final bool isApproved;
  final bool isAvailable;

  AppUser.fromJson(Json json)
      : id = _id(json),
        name = json['name'] ?? '',
        email = json['email'] ?? '',
        phone = json['phone'] ?? '',
        role = json['role'] ?? 'CUSTOMER',
        workshopName = json['workshopName'] ?? '',
        address = json['address'] ?? '',
        bio = json['bio'] ?? '',
        specializations = List<String>.from(json['specializations'] ?? const []),
        rating = (json['avgRating'] as num? ?? 0).toDouble(),
        reviewCount = (json['totalReviews'] as num? ?? 0).toInt(),
        experienceYears = (json['experienceYears'] as num? ?? 0).toInt(),
        completedJobs = (json['completedJobs'] as num? ?? 0).toInt(),
        isApproved = json['isApproved'] ?? true,
        isAvailable = json['isAvailable'] ?? true;

  bool get isMechanic => role == 'MECHANIC';
  bool get isCustomer => role == 'CUSTOMER';
}

class Vehicle {
  final String id;
  final String name;
  final String plate;
  final String fuel;
  final int mileage;

  Vehicle.fromJson(Json json)
      : id = _id(json),
        name = '${json['year'] ?? ''} ${json['make'] ?? ''} ${json['model'] ?? ''}'.trim(),
        plate = json['licensePlate'] ?? '',
        fuel = (json['fuelType'] as String? ?? '').toLowerCase(),
        mileage = (json['mileage'] as num? ?? 0).toInt();
}

class RepairRequest {
  final String id;
  final String status;
  final String category;
  final String description;
  final String address;
  final String? carStarts;
  final String? contactPhone;
  final num? price;
  final num? agreedPrice;
  final bool isEmergency;
  final DateTime? createdAt;
  final DateTime? expiresAt;
  final List<String> photos;
  final double? lat;
  final double? lng;
  final String _carName;
  final Vehicle? vehicle;
  final AppUser? customer;
  final AppUser? mechanic;

  RepairRequest.fromJson(Json json)
      : id = _id(json),
        status = json['status'] ?? 'OPEN',
        category = json['serviceCategory'] ?? '',
        description = json['description'] ?? '',
        address = json['address'] ?? '',
        carStarts = json['carStarts'],
        contactPhone = json['contactPhone'],
        price = json['offeredBudget'],
        agreedPrice = json['finalCost'] ?? json['estimatedCost'],
        isEmergency = json['isEmergency'] ?? false,
        createdAt = _date(json['createdAt']),
        expiresAt = _date(json['expiresAt']),
        photos = List<String>.from(json['mediaUrls'] ?? const []),
        lat = _coordinate(json, 1),
        lng = _coordinate(json, 0),
        _carName = json['carModelName'] ?? '',
        vehicle = _object(json['vehicleId']) == null ? null : Vehicle.fromJson(_object(json['vehicleId'])!),
        customer = _object(json['customerId']) == null ? null : AppUser.fromJson(_object(json['customerId'])!),
        mechanic =
            _object(json['assignedMechanicId']) == null ? null : AppUser.fromJson(_object(json['assignedMechanicId'])!);

  static double? _coordinate(Json json, int index) {
    final list = _object(json['location'])?['coordinates'];
    return list is List && list.length == 2 ? (list[index] as num).toDouble() : null;
  }

  String get carName => _carName.isNotEmpty ? _carName : vehicle?.name ?? 'Car';
  bool get isOpen => status == 'OPEN' || status == 'BIDDING';
  bool get isActive => isOpen || status == 'ASSIGNED' || status == 'IN_PROGRESS';
  bool get isExpired => isOpen && expiresAt != null && expiresAt!.isBefore(DateTime.now());

  /// GPS position if the customer shared it, otherwise the typed address.
  String get mapQuery => lat != null ? '$lat,$lng' : address;
}

class Offer {
  final String id;
  final String status;
  final num total;
  final num labour;
  final num parts;
  final num inspection;
  final int arrivalMinutes;
  final int repairMinutes;
  final bool acceptedCustomerPrice;
  final String note;
  final String label;
  final num score;
  final num? distanceKm;
  final AppUser? mechanic;
  final String requestId;
  final RepairRequest? request;

  Offer.fromJson(Json json)
      : id = _id(json),
        status = json['status'] ?? 'PENDING',
        total = json['totalCost'] ?? 0,
        labour = json['laborCost'] ?? 0,
        parts = json['partsCost'] ?? 0,
        inspection = json['inspectionFee'] ?? 0,
        arrivalMinutes = (json['estimatedArrivalMinutes'] as num? ?? 0).toInt(),
        repairMinutes = (json['estimatedCompletionMinutes'] as num? ?? 60).toInt(),
        acceptedCustomerPrice = json['acceptedCustomerBudget'] ?? false,
        note = json['note'] ?? '',
        label = json['recommendationLabel'] == 'Verified Offer' ? '' : json['recommendationLabel'] ?? '',
        score = json['score'] ?? 0,
        distanceKm = json['distanceKm'],
        mechanic = _object(json['mechanicId']) == null ? null : AppUser.fromJson(_object(json['mechanicId'])!),
        requestId = _id(json['requestId']),
        request = _object(json['requestId']) == null ? null : RepairRequest.fromJson(_object(json['requestId'])!);

  bool get isPending => status == 'PENDING';
}

class Review {
  final String customerName;
  final int rating;
  final String comment;

  Review.fromJson(Json json)
      : customerName = _object(json['customerId'])?['name'] ?? 'Customer',
        rating = (json['rating'] as num? ?? 0).toInt(),
        comment = json['comment'] ?? '';
}

class ChatMessage {
  final String id;
  final String conversationId;
  final String text;
  final String senderId;
  final String senderName;
  final String receiverId;
  final String receiverName;
  final DateTime? sentAt;

  ChatMessage.fromJson(Json json)
      : id = _id(json),
        conversationId = json['conversationId'] ?? '',
        text = json['text'] ?? '',
        senderId = _id(json['senderId']),
        senderName = _object(json['senderId'])?['name'] ?? '',
        receiverId = _id(json['receiverId']),
        receiverName = _object(json['receiverId'])?['name'] ?? '',
        sentAt = _date(json['createdAt']);
}
