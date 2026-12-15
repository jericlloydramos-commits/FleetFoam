import fs from 'fs';
import path from 'path';
import { Booking, Job } from '@/lib/types';

export const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
export const DATA_DIR = IS_SERVERLESS ? '/tmp/fleetfoam-data' : path.join(process.cwd(), '.data');

const BUNDLED_JOBS_FILE = path.join(process.cwd(), '.data', 'shared_jobs.json');
const JOBS_FILE = path.join(DATA_DIR, 'shared_jobs.json');

/** Reads shared jobs from writable data directory, falling back to bundled seed data on serverless. */
export function readSharedJobs(): Job[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const targetFile = fs.existsSync(JOBS_FILE)
      ? JOBS_FILE
      : IS_SERVERLESS && fs.existsSync(BUNDLED_JOBS_FILE)
      ? BUNDLED_JOBS_FILE
      : null;

    if (!targetFile) {
      return [];
    }

    const parsed = JSON.parse(fs.readFileSync(targetFile, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Persists the shared jobs array to the active runtime data directory. */
export function writeSharedJobs(jobs: Job[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(JOBS_FILE, JSON.stringify(jobs, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save shared jobs file:', err);
  }
}

/** Returns true if a non-cancelled booking already occupies the given date and time slot. */
export function hasSharedJobConflict(date: string, timeSlot: string): boolean {
  const jobs = readSharedJobs();
  return jobs.some(
    (j) =>
      j.booking?.appointment_date === date &&
      j.booking?.time_slot === timeSlot &&
      j.status !== 'CANCELLED'
  );
}

/** Ensures a newly created booking has a synchronized job record in the shared server store. */
export function upsertSharedJobFromBooking(booking: Booking): Job {
  const jobs = readSharedJobs();
  const existing = jobs.find((j) => j.booking_id === booking.id || j.id === booking.id);
  if (existing) {
    existing.booking = { ...existing.booking, ...booking };
    existing.status = booking.status || existing.status;
    existing.updated_at = new Date().toISOString();
    writeSharedJobs(jobs);
    return existing;
  }

  const newJob: Job = {
    id: `job-${booking.id.substring(0, 8)}`,
    booking_id: booking.id,
    claim_status: 'NONE',
    status: booking.status || 'SCHEDULED',
    is_approved: Boolean(booking.is_approved),
    customer_phone: booking.customer_phone,
    updated_at: new Date().toISOString(),
    created_at: booking.created_at || new Date().toISOString(),
    lat: booking.lat || 14.5505,
    lng: booking.lng || 121.0494,
    current_location_ph: booking.service_location,
    booking,
  };

  jobs.unshift(newJob);
  writeSharedJobs(jobs);
  return newJob;
}

/** Removes any job associated with the deleted booking ID from the shared server store. */
export function removeSharedJobByBookingId(bookingOrJobId: string): boolean {
  const jobs = readSharedJobs();
  const jobPrefixId = `job-${bookingOrJobId.substring(0, 8)}`;
  const filtered = jobs.filter(
    (j) =>
      j.booking_id !== bookingOrJobId &&
      j.id !== bookingOrJobId &&
      j.id !== jobPrefixId
  );

  if (filtered.length === jobs.length) {
    return false;
  }

  writeSharedJobs(filtered);
  return true;
}

