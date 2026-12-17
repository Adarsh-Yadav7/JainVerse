import type { LegalConsentStatusResponse, LegalDocumentKey, LegalDocumentRecord } from "@jain-yatra/shared";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

export type BookingReviewDetails = {
  interest_id: string;
  interest_status: string;
  yatra_id: string;
  yatra_name: string;
  starting_city_name: string;
  destination_name: string;
  departure_date: string;
  return_date: string;
  duration_days: number;
  package_price: number;
  food: string | null;
  food_options: string[];
  food_other_details: string | null;
  accommodation: string | null;
  transportation: string | null;
  inclusions: string | null;
  exclusions: string | null;
  terms: string | null;
  organiser_id: string;
  organiser_name: string;
  food_policy_version: string;
  cancellation_policy_version: string;
  already_accepted: boolean;
  reconfirm_reason: string | null;
  has_pending_or_paid: boolean;
};

export type YatraComplianceStatus = {
  has_compliance_record: boolean;
  is_current: boolean;
  latest_revision: number;
  latest_accepted_at: string | null;
  latest_snapshot_hash: string | null;
  current_snapshot_hash: string;
  food_policy_version: string | null;
};

export type PhotoContentConsentStatus = {
  confirmed: boolean;
  policy_version: string | null;
  accepted_version: string | null;
  accepted_at: string | null;
};

export async function fetchMyLegalConsentStatus(): Promise<LegalConsentStatusResponse> {
  return rpc<LegalConsentStatusResponse>("get_my_legal_consent_status");
}

export async function fetchLegalDocumentByKey(
  documentKey: LegalDocumentKey,
  authenticated: boolean,
): Promise<LegalDocumentRecord | null> {
  if (authenticated) {
    const { data, error } = await supabase
      .from("legal_documents")
      .select("*")
      .eq("document_key", documentKey)
      .eq("is_active", true)
      .maybeSingle();
    if (!error && data) {
      return data as LegalDocumentRecord;
    }
  }

  if (documentKey === "terms_conditions" || documentKey === "privacy_policy") {
    const data = await rpc<LegalDocumentRecord | null>("get_public_legal_document", {
      p_document_key: documentKey,
    });
    return data ?? null;
  }

  return null;
}

export async function acceptOnboardingLegalDocuments(params: {
  documentKeys: LegalDocumentKey[];
  accuracyConfirmed?: boolean;
  marketingConsent?: boolean | null;
}): Promise<LegalConsentStatusResponse> {
  return rpc<LegalConsentStatusResponse>("accept_onboarding_legal_documents", {
    p_document_keys: params.documentKeys,
    p_accuracy_confirmed: Boolean(params.accuracyConfirmed),
    p_marketing_consent: params.marketingConsent ?? null,
  });
}

export async function setMarketingConsent(consent: boolean, source: string) {
  return rpc<{
    user_id: string;
    consent_status: boolean;
    consent_source: string;
    accepted_at: string | null;
    withdrawn_at: string | null;
  }>("set_marketing_consent", {
    p_consent: consent,
    p_source: source,
  });
}

export async function fetchBookingReviewDetails(interestId: string): Promise<BookingReviewDetails> {
  return rpc<BookingReviewDetails>("get_booking_review_details", {
    p_interest_id: interestId,
  });
}

export async function recordBookingPolicyAcceptance(params: {
  interestId: string;
  itineraryReviewed: boolean;
  accommodationTransportReviewed: boolean;
  foodPolicyAccepted: boolean;
  refundPolicyReviewed: boolean;
  independentOrganiserAcknowledged: boolean;
}) {
  return rpc("record_booking_policy_acceptance", {
    p_interest_id: params.interestId,
    p_itinerary_reviewed: params.itineraryReviewed,
    p_accommodation_transport_reviewed: params.accommodationTransportReviewed,
    p_food_policy_accepted: params.foodPolicyAccepted,
    p_refund_policy_reviewed: params.refundPolicyReviewed,
    p_independent_organiser_acknowledged: params.independentOrganiserAcknowledged,
  });
}

export async function fetchYatraComplianceStatus(yatraId: string): Promise<YatraComplianceStatus> {
  return rpc<YatraComplianceStatus>("get_yatra_compliance_status", {
    p_yatra_id: yatraId,
  });
}

export async function recordYatraComplianceAcceptance(params: {
  yatraId: string;
  vegetarianMeal: boolean;
  dietaryDisclosure: boolean;
  listingAccuracy: boolean;
  accommodationTransport: boolean;
  cancellationPolicy: boolean;
  organiserResponsibility: boolean;
}) {
  return rpc("record_yatra_compliance_acceptance", {
    p_yatra_id: params.yatraId,
    p_vegetarian_meal: params.vegetarianMeal,
    p_dietary_disclosure: params.dietaryDisclosure,
    p_listing_accuracy: params.listingAccuracy,
    p_accommodation_transport: params.accommodationTransport,
    p_cancellation_policy: params.cancellationPolicy,
    p_organiser_responsibility: params.organiserResponsibility,
  });
}

export async function fetchPhotoContentConsentStatus(
  yatraId: string,
): Promise<PhotoContentConsentStatus> {
  return rpc<PhotoContentConsentStatus>("get_photo_content_consent_status", {
    p_yatra_id: yatraId,
  });
}

export async function recordPhotoContentAcceptance(yatraId: string) {
  return rpc("record_photo_content_acceptance", {
    p_yatra_id: yatraId,
  });
}
