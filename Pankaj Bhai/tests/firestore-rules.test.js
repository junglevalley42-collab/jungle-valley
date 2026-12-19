import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";

const projectId = "demo-junglevalley";
let testEnv;

function booking(referenceId, propertyId = "published-stay", accommodationName = "Published cabin") {
  return {
    name: "Test Guest",
    email: "guest@example.test",
    phone: "+15555550123",
    propertyId,
    accommodationName,
    referenceId,
    checkIn: "2030-01-10",
    checkOut: "2030-01-12",
    guests: 2,
    rooms: 1,
    whatsappConsent: false,
    message: "",
    sourcePage: "booking",
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
}

before(async () => {
  const rules = await readFile(new URL("../firebase/firestore.rules", import.meta.url), "utf8");
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "accommodations", "published-stay"), { name: "Published cabin", enabled: true });
    await setDoc(doc(db, "accommodations", "hidden-stay"), { name: "Hidden cabin", enabled: false });
    await setDoc(doc(db, "bookings", "existing-booking"), booking("existing-booking"));
    await setDoc(doc(db, "managerAccess", "booking-manager"), {
      active: true,
      permissions: { "bookings.read": true, "bookings.update": true }
    });
  });
});

after(async () => {
  await testEnv.cleanup();
});

test("public booking creation accepts only a published accommodation and matching reference", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(
    doc(db, "bookings", "new-booking"),
    booking("new-booking", "published-stay", "Published cabin")
  ));
  await assertFails(setDoc(
    doc(db, "bookings", "hidden-booking"),
    booking("hidden-booking", "hidden-stay", "Hidden cabin")
  ));
  await assertFails(setDoc(
    doc(db, "bookings", "reference-mismatch"),
    booking("not-the-document-id")
  ));
});

test("customers cannot read or update bookings", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "bookings", "existing-booking")));
  await assertFails(updateDoc(doc(db, "bookings", "existing-booking"), {
    status: "confirmed",
    updatedAt: serverTimestamp()
  }));
});

test("booking managers can atomically change status and append immutable history", async () => {
  const db = testEnv.authenticatedContext("booking-manager").firestore();
  await assertFails(updateDoc(doc(db, "bookings", "existing-booking"), {
    status: "confirmed",
    updatedAt: serverTimestamp()
  }));
  const batch = writeBatch(db);
  batch.update(doc(db, "bookings", "existing-booking"), {
    status: "confirmed",
    statusEventId: "confirmation",
    updatedAt: serverTimestamp()
  });
  batch.set(doc(collection(db, "bookings", "existing-booking", "statusHistory"), "confirmation"), {
    status: "confirmed",
    previousStatus: "pending",
    actorUid: "booking-manager",
    actorEmail: "manager@example.test",
    createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());

  const history = await getDocs(collection(db, "bookings", "existing-booking", "statusHistory"));
  if (history.size !== 1 || history.docs[0].data().status !== "confirmed") {
    throw new Error("Status history entry was not persisted.");
  }
  await assertFails(updateDoc(history.docs[0].ref, { status: "cancelled" }));
});
