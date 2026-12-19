import { createHmac, timingSafeEqual } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";

initializeApp();
const db = getFirestore();
const accessToken = defineSecret("WHATSAPP_ACCESS_TOKEN");
const phoneNumberId = defineSecret("WHATSAPP_PHONE_NUMBER_ID");
const webhookVerifyToken = defineSecret("WHATSAPP_VERIFY_TOKEN");
const appSecret = defineSecret("WHATSAPP_APP_SECRET");
const region = "us-central1";

const defaultTemplates = {
  confirmation: "Hello {customerName}, your booking at {resortName} is confirmed. Accommodation: {accommodationName}. Dates: {checkIn} to {checkOut}. Guests: {guests}, rooms: {rooms}. Reference: {bookingReference}.",
  rejection: "Hello {customerName}, we are unable to confirm your enquiry for {accommodationName} from {checkIn} to {checkOut}. Please contact us about other dates. {resortName}",
  cancellation: "Hello {customerName}, your booking enquiry {bookingReference} for {accommodationName} has been cancelled. {resortName}"
};
const statuses = {
  confirmation: "confirmed",
  rejection: "rejected",
  cancellation: "cancelled"
};

function isValidDocumentId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 150 && !value.includes("/");
}

function normalizePhone(value, countryCode = "") {
  const raw = String(value || "").trim();
  let digits = raw.replace(/\D/g, "");
  if (!raw.startsWith("+")) {
    const country = String(countryCode || "").replace(/\D/g, "");
    if (!country) return "";
    digits = digits.replace(/^0+/, "");
    if (!digits.startsWith(country)) digits = `${country}${digits}`;
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : "";
}

function fillTemplate(template, data) {
  return String(template || "").replace(/\{(\w+)\}/g, (_match, key) => String(data[key] ?? ""));
}

async function assertBookingManager(uid, claims = {}) {
  if (claims.admin === true) return;
  const manager = await db.doc(`managerAccess/${uid}`).get();
  const permissions = manager.data()?.permissions || {};
  if (!manager.exists || manager.data()?.active !== true || permissions["bookings.update"] !== true) {
    throw new HttpsError("permission-denied", "Booking update access is required.");
  }
}

export const sendBookingWhatsApp = onCall(
  { region, secrets: [accessToken, phoneNumberId] },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in to send a booking message.");

    await assertBookingManager(uid, request.auth.token);
    const { bookingId, type } = request.data || {};
    if (!isValidDocumentId(bookingId) || !Object.hasOwn(statuses, type)) {
      throw new HttpsError("invalid-argument", "A valid booking and message type are required.");
    }

    const bookingRef = db.doc(`bookings/${bookingId}`);
    const [bookingSnapshot, settingsSnapshot] = await Promise.all([
      bookingRef.get(),
      db.doc("settings/public").get()
    ]);
    if (!bookingSnapshot.exists) throw new HttpsError("not-found", "Booking not found.");
    const booking = bookingSnapshot.data();
    if (booking.status !== statuses[type]) {
      throw new HttpsError("failed-precondition", "Update the booking status before sending this message.");
    }
    if (booking.whatsappConsent !== true) {
      throw new HttpsError("failed-precondition", "The customer has not consented to WhatsApp updates.");
    }

    const settings = settingsSnapshot.data() || {};
    const whatsapp = settings.whatsapp || {};
    if (whatsapp.apiEnabled !== true) {
      throw new HttpsError("failed-precondition", "WhatsApp Cloud API sending is disabled in business settings.");
    }
    const recipient = normalizePhone(booking.phone, whatsapp.countryCode);
    if (!recipient) {
      throw new HttpsError("failed-precondition", "The customer phone number needs a valid international country code.");
    }

    const templates = whatsapp.templates || {};
    const templateKey = type === "confirmation" ? "bookingConfirmation" : type === "rejection" ? "bookingRejection" : "bookingCancellation";
    const template = templates[templateKey] || defaultTemplates[type];
    const values = {
      customerName: booking.name || "",
      customerPhone: booking.phone || "",
      customerEmail: booking.email || "",
      accommodationName: booking.accommodationName || "",
      checkIn: booking.checkIn || "",
      checkOut: booking.checkOut || "",
      guests: booking.guests || "",
      rooms: booking.rooms || 1,
      message: booking.message || "",
      bookingReference: booking.referenceId || bookingId,
      resortName: settings.branding?.name || "Jungle Valley"
    };
    const message = fillTemplate(template, values).trim();
    if (!message || message.length > 4000) {
      throw new HttpsError("failed-precondition", "The configured WhatsApp message must contain 1 to 4,000 characters.");
    }

    const trackingRef = db.collection("whatsapp_messages").doc();
    await trackingRef.set({
      bookingId,
      type,
      status: "sending",
      requestedBy: uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    let providerMessageId;
    try {
      const response = await fetch(`https://graph.facebook.com/v22.0/${encodeURIComponent(phoneNumberId.value())}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken.value()}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "text",
          text: { body: message, preview_url: false }
        })
      });
      const responseBody = await response.json();
      if (!response.ok) {
        const detail = responseBody?.error?.message || `Meta Graph API returned HTTP ${response.status}.`;
        throw new Error(detail);
      }
      providerMessageId = responseBody?.messages?.[0]?.id;
      if (typeof providerMessageId !== "string" || !providerMessageId) {
        throw new Error("Meta accepted no message ID.");
      }
    } catch (error) {
      const safeError = String(error?.message || "Unknown WhatsApp API error").slice(0, 300);
      try {
        await trackingRef.update({
          status: "failed",
          error: safeError,
          updatedAt: FieldValue.serverTimestamp()
        });
      } catch (trackingError) {
        logger.error("Could not record the failed WhatsApp message request.", trackingError);
      }
      logger.warn("WhatsApp Cloud API message request failed.", { bookingId, type, error: safeError });
      throw new HttpsError("unavailable", `WhatsApp message request failed: ${safeError}`);
    }
    try {
      await trackingRef.update({
        providerMessageId,
        status: "accepted",
        updatedAt: FieldValue.serverTimestamp()
      });
    } catch (trackingError) {
      logger.error("Meta accepted the WhatsApp message, but its tracking record could not be updated.", trackingError);
      return { status: "accepted", messageId: providerMessageId, trackingStatus: "unavailable" };
    }
    return { status: "accepted", messageId: providerMessageId };
  }
);

function matchesSignature(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== "string") return false;
  const supplied = signature.match(/^sha256=([a-f0-9]{64})$/i)?.[1];
  if (!supplied) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const actual = Buffer.from(supplied, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function secureStringEqual(value, expected) {
  const actual = Buffer.from(String(value || ""));
  const target = Buffer.from(String(expected || ""));
  return actual.length === target.length && timingSafeEqual(actual, target);
}

export const whatsappStatusWebhook = onRequest(
  { region, secrets: [webhookVerifyToken, appSecret] },
  async (request, response) => {
    if (request.method === "GET") {
      const query = request.query;
      if (query["hub.mode"] !== "subscribe" || !secureStringEqual(query["hub.verify_token"], webhookVerifyToken.value())) {
        response.status(403).send("Webhook verification failed.");
        return;
      }
      response.status(200).send(String(query["hub.challenge"] || ""));
      return;
    }

    if (request.method !== "POST") {
      response.set("Allow", "GET, POST").status(405).send("Method not allowed.");
      return;
    }
    if (!matchesSignature(request.rawBody, request.get("x-hub-signature-256"), appSecret.value())) {
      response.status(401).send("Invalid webhook signature.");
      return;
    }

    try {
      const messageStatuses = (request.body?.entry || [])
        .flatMap((entry) => entry.changes || [])
        .flatMap((change) => change.value?.statuses || []);
      for (const update of messageStatuses) {
        if (typeof update.id !== "string" || !["sent", "delivered", "read", "failed"].includes(update.status)) continue;
        const found = await db.collection("whatsapp_messages")
          .where("providerMessageId", "==", update.id)
          .limit(1)
          .get();
        if (found.empty) continue;

        const statusUpdate = { status: update.status, updatedAt: FieldValue.serverTimestamp() };
        const providerTime = Number(update.timestamp);
        const timestamp = Number.isFinite(providerTime) && providerTime > 0
          ? new Date(providerTime * 1000)
          : null;
        if (timestamp) statusUpdate[`${update.status}At`] = timestamp;
        if (update.status === "failed") {
          statusUpdate.error = (update.errors || [])
            .map((item) => `${item.code || "error"}: ${item.title || item.message || "Delivery failed"}`)
            .join("; ")
            .slice(0, 300);
        }
        await found.docs[0].ref.update(statusUpdate);
      }
      response.status(200).send("EVENT_RECEIVED");
    } catch (error) {
      logger.error("WhatsApp status webhook processing failed.", error);
      response.status(500).send("Could not process webhook event.");
    }
  }
);
