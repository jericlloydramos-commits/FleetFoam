import { NextRequest, NextResponse } from 'next/server';
import { supabase, isMockMode } from '@/lib/supabase';
import { readSharedJobs, writeSharedJobs } from '@/lib/server-jobs-store';
import { Job, JobStatus, Profile, Booking } from '@/lib/types';

const FALLBACK_CREW_PROFILES: Record<string, Profile> = {
  'fbf9ee78-d157-4541-a153-00a9fcaca1b8': {
    id: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
    email: 'crew@fleetfoam.com',
    name: 'Marcus Vance (Crew Specialist)',
    role: 'CREW',
    status: 'ACTIVE',
  },
  '9745c6fb-04b5-4e3c-8177-80992f66a0f3': {
    id: '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
    email: 'jeric@gmail.com',
    name: 'JERIC LLOYD RAMOS',
    role: 'CREW',
    status: 'ACTIVE',
  },
};

function findCrewScheduleConflict(jobs: Job[], currentJob: Job, crewId: string): Job | undefined {
  const targetDate = currentJob.booking?.appointment_date;
  const targetSlot = currentJob.booking?.time_slot;
  if (!crewId || !targetDate || !targetSlot) return undefined;

  return jobs.find(
    (j) =>
      j.id !== currentJob.id &&
      j.booking_id !== currentJob.booking_id &&
      j.assigned_to === crewId &&
      j.status !== 'COMPLETED' &&
      j.status !== 'CANCELLED' &&
      j.booking?.appointment_date === targetDate &&
      j.booking?.time_slot === targetSlot
  );
}

// Ensure all database bookings exist as jobs
async function getOrSyncAllJobs(): Promise<Job[]> {
  const currentJobs = readSharedJobs();

  if (!isMockMode) {
    try {
      // Fetch live bookings and profiles from Supabase
      const [{ data: dbBookings }, { data: dbProfiles }, { data: dbServices }] = await Promise.all([
        supabase.from('bookings').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('*'),
        supabase.from('services').select('*'),
      ]);

      if (dbBookings && Array.isArray(dbBookings)) {
        const profilesMap = new Map<string, Profile>();
        (dbProfiles || []).forEach((p: Profile) => profilesMap.set(p.id, p));

        const servicesMap = new Map();
        (dbServices || []).forEach((s) => servicesMap.set(s.id, s));

        let updated = false;

        for (const b of dbBookings) {
          let job = currentJobs.find((j) => j.booking_id === b.id || j.id === b.id);
          const service = servicesMap.get(b.service_id);

          const fullBooking: Booking = {
            id: b.id,
            customer_id: b.customer_id,
            service_id: b.service_id,
            vehicle_make: b.vehicle_make,
            vehicle_model: b.vehicle_model,
            vehicle_plate: b.vehicle_plate,
            service_location: b.service_location,
            appointment_date: b.appointment_date,
            time_slot: b.time_slot,
            status: b.status as JobStatus,
            created_at: b.created_at,
            service,
          };

          if (!job) {
            job = {
              id: 'job-' + b.id.substring(0, 8),
              booking_id: b.id,
              status: b.status as JobStatus,
              updated_at: new Date().toISOString(),
              created_at: b.created_at,
              booking: fullBooking,
            };
            currentJobs.push(job);
            updated = true;
          } else {
            // Update booking details and status without reverting in-app approval/revisit states
            job.booking = { ...job.booking, ...fullBooking };
            const dbStatus = b.status as JobStatus;
            const preserveLocalWorkflowStatus =
              (job.status === 'AWAITING_APPROVAL' || job.status === 'NEEDS_REVISIT') &&
              dbStatus !== 'COMPLETED' &&
              dbStatus !== 'CANCELLED';
            if (!preserveLocalWorkflowStatus && dbStatus) {
              job.status = dbStatus;
            }
          }

          // Hydrate assignee if assigned_to is present
          if (job.assigned_to && !job.assignee) {
            job.assignee = profilesMap.get(job.assigned_to);
          }
        }

        // Sanitize any legacy phantom crew (Carl Amil / Jaylord) to real Supabase crew
        currentJobs.forEach((job) => {
          if (job.assignee?.name === 'Carl Amil' || job.assigned_to === '32251872-73cb-47ee-8274-ae076bbfa924') {
            const marcus = profilesMap.get('fbf9ee78-d157-4541-a153-00a9fcaca1b8');
            job.assigned_to = marcus?.id || 'fbf9ee78-d157-4541-a153-00a9fcaca1b8';
            job.assignee = marcus || {
              id: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
              email: 'crew@fleetfoam.com',
              name: 'Marcus Vance (Crew Specialist)',
              role: 'CREW'
            };
            updated = true;
          } else if (job.assignee?.name === 'Jaylord' || job.assigned_to === '9a744ca1-a1ba-4b73-bdf3-bee33c0bee99') {
            const jeric = profilesMap.get('9745c6fb-04b5-4e3c-8177-80992f66a0f3');
            job.assigned_to = jeric?.id || '9745c6fb-04b5-4e3c-8177-80992f66a0f3';
            job.assignee = jeric || {
              id: '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
              email: 'jeric@gmail.com',
              name: 'JERIC LLOYD RAMOS',
              role: 'CREW'
            };
            updated = true;
          }
        });

        if (updated) {
          writeSharedJobs(currentJobs);
        }
      }
    } catch (err) {
      console.warn('Could not sync jobs with Supabase:', err);
    }
  }

  return currentJobs;
}

// GET /api/jobs — Returns all jobs across all tabs & profiles
export async function GET() {
  const jobs = await getOrSyncAllJobs();
  return NextResponse.json({ jobs });
}

// POST /api/jobs — Assign crew, update status, or claim job across tabs & profiles
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, jobId, crewId, status } = body;

    if (action === 'RESET_DEMO') {
      const cleanBookings = [
        {
          id: '10000000-0000-0000-0000-000000000001',
          customer_id: '7b7d8bc3-8ac5-4960-aead-eda25f942ca9',
          service_id: '22222222-2222-2222-2222-222222222222',
          vehicle_make: 'Ford',
          vehicle_model: 'Ranger',
          vehicle_plate: 'HDHR-686',
          service_location: 'J.P. Laurel Ave, Bajada, Davao City, Mindanao',
          appointment_date: '2026-09-14',
          time_slot: '11:00 AM - 12:30 PM',
          status: 'SCHEDULED'
        },
        {
          id: '20000000-0000-0000-0000-000000000002',
          customer_id: 'bcf9a5cd-ae4a-4808-9656-a6b72f4b9b2e',
          service_id: '11111111-1111-1111-1111-111111111111',
          vehicle_make: 'Toyota',
          vehicle_model: 'Fortuner',
          vehicle_plate: 'HHNU-843',
          service_location: 'BGC, Taguig City, Metro Manila',
          appointment_date: '2026-09-14',
          time_slot: '09:30 AM - 11:00 AM',
          status: 'AWAITING_APPROVAL'
        },
        {
          id: '30000000-0000-0000-0000-000000000003',
          customer_id: 'c6c8c51f-4677-4655-b6b3-bc06ba7d1398',
          service_id: '33333333-3333-3333-3333-333333333333',
          vehicle_make: 'Toyota',
          vehicle_model: 'Hilux Conquest',
          vehicle_plate: 'NQU-512',
          service_location: 'Ayala Boulevard, Cebu City',
          appointment_date: '2026-09-14',
          time_slot: '01:30 PM - 03:00 PM',
          status: 'SCHEDULED'
        }
      ];

      if (!isMockMode) {
        try {
          await supabase.from('jobs').delete().neq('id', '00000000-0000-0000-0000-000000000000');
          await supabase.from('bookings').delete().neq('id', '00000000-0000-0000-0000-000000000000');
          await supabase.from('bookings').upsert(cleanBookings);
        } catch {}
      }

      const cleanJobs = [
        {
          id: 'job-10000001',
          booking_id: '10000000-0000-0000-0000-000000000001',
          status: 'SCHEDULED',
          updated_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          assigned_to: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
          assignee: {
            id: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
            email: 'crew@fleetfoam.com',
            name: 'Marcus Vance (Crew Specialist)',
            role: 'CREW'
          },
          booking: {
            ...cleanBookings[0],
            customer_name: 'Romer DelaCruz',
            customer_email: 'romer@gmail.com',
            service: {
              id: '22222222-2222-2222-2222-222222222222',
              name: 'Full Fleet Interior & Exterior',
              description: 'Complete exterior foam wash, spray paint sealant, deep interior vacuum, steam sanitation, and leather conditioning.',
              duration_min: 90,
              price: 1899.00
            }
          }
        },
        {
          id: 'job-20000002',
          booking_id: '20000000-0000-0000-0000-000000000002',
          status: 'AWAITING_APPROVAL',
          updated_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          assigned_to: '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
          assignee: {
            id: '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
            email: 'jeric@gmail.com',
            name: 'JERIC LLOYD RAMOS',
            role: 'CREW'
          },
          booking: {
            ...cleanBookings[1],
            customer_name: 'EARLSTEPHEN PALICTE SENORAN',
            customer_email: 'earl@gmail.com',
            service: {
              id: '11111111-1111-1111-1111-111111111111',
              name: 'Express Foam Wash',
              description: 'Exterior high-pressure foam bath, hand shampoo wash, tire gloss, and crystal exterior window polish.',
              duration_min: 45,
              price: 799.00
            }
          }
        },
        {
          id: 'job-30000003',
          booking_id: '30000000-0000-0000-0000-000000000003',
          status: 'SCHEDULED',
          updated_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          assigned_to: null,
          assignee: null,
          claim_status: 'NONE',
          booking: {
            ...cleanBookings[2],
            customer_name: 'Mark Algones',
            customer_email: 'algones@gmail.com',
            service: {
              id: '33333333-3333-3333-3333-333333333333',
              name: 'Ceramic Shield & Engine Bay Detail',
              description: 'Full executive detail, hydrophobic ceramic gloss coating, and comprehensive engine bay degrease.',
              duration_min: 150,
              price: 3499.00
            }
          }
        }
      ];

      writeSharedJobs(cleanJobs as unknown as Job[]);
      return NextResponse.json({ success: true, count: cleanJobs.length, jobs: cleanJobs });
    }

    const jobs = await getOrSyncAllJobs();
    const jobIndex = jobs.findIndex(
      (j) =>
        (jobId && (j.id === jobId || j.booking_id === jobId)) ||
        (body.bookingId && j.booking_id === body.bookingId)
    );

    if (
      jobIndex === -1 &&
      action !== 'SYNC_ALL' &&
      action !== 'DELETE_JOB' &&
      !(action === 'UPDATE_STATUS' && body.bookingId)
    ) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    if (action === 'ASSIGN') {
      const currentJob = jobs[jobIndex];
      const conflictJob = crewId ? findCrewScheduleConflict(jobs, currentJob, crewId) : undefined;

      if (conflictJob) {
        const conflictPlate = conflictJob.booking?.vehicle_plate || conflictJob.id.substring(0, 8);
        return NextResponse.json(
          {
            error: `Crew Schedule Conflict: Specialist is already assigned to another active job (${conflictJob.booking?.vehicle_make || 'Vehicle'} ${conflictJob.booking?.vehicle_model || ''} [Plate: ${conflictPlate}]) on ${currentJob.booking?.appointment_date} at ${currentJob.booking?.time_slot}. Double-booking the same specialist is prohibited.`,
            code: 'CREW_SCHEDULE_CONFLICT',
            conflictingJobId: conflictJob.id,
          },
          { status: 409 }
        );
      }

      let crewProfile: Profile | null = null;
      if (crewId && !isMockMode) {
        try {
          const { data: p } = await supabase.from('profiles').select('*').eq('id', crewId).maybeSingle();
          if (p) crewProfile = p as Profile;
        } catch {}
      }
      if (crewId && !crewProfile) {
        crewProfile =
          FALLBACK_CREW_PROFILES[crewId] ||
          jobs.find((j) => j.assigned_to === crewId && j.assignee)?.assignee ||
          null;
      }

      jobs[jobIndex].assigned_to = crewId || undefined;
      jobs[jobIndex].assignee = crewProfile || undefined;
      jobs[jobIndex].updated_at = new Date().toISOString();

      writeSharedJobs(jobs);

      // Async sync to Supabase
      if (!isMockMode && jobs[jobIndex].booking_id) {
        supabase
          .from('jobs')
          .upsert({
            id: jobs[jobIndex].id,
            booking_id: jobs[jobIndex].booking_id,
            assigned_to: crewId || null,
            status: jobs[jobIndex].status,
            updated_at: new Date().toISOString(),
          })
          .then();
      }

      return NextResponse.json({ success: true, job: jobs[jobIndex] });
    }

    if (action === 'UPDATE_STATUS') {
      const nextStatus = status as JobStatus;
      const now = new Date().toISOString();
      const targetBookingId =
        body.bookingId || (jobIndex !== -1 ? jobs[jobIndex].booking_id : undefined) || jobId;

      if (jobIndex !== -1) {
        jobs[jobIndex].status = nextStatus;
        jobs[jobIndex].updated_at = now;
        if (body.rating !== undefined) {
          jobs[jobIndex].rating = body.rating;
          jobs[jobIndex].rated_at = now;
        }
        if (body.review !== undefined) jobs[jobIndex].review = body.review;
        if (body.customer_feedback !== undefined) {
          jobs[jobIndex].customer_feedback = body.customer_feedback;
        }
        if (jobs[jobIndex].booking) {
          jobs[jobIndex].booking!.status = nextStatus;
          if (body.rating !== undefined) {
            jobs[jobIndex].booking!.rating = body.rating;
            jobs[jobIndex].booking!.rated_at = now;
          }
          if (body.review !== undefined) jobs[jobIndex].booking!.review = body.review;
          if (body.customer_feedback !== undefined) {
            jobs[jobIndex].booking!.customer_feedback = body.customer_feedback;
          }
        }
        writeSharedJobs(jobs);
      }

      if (!isMockMode && targetBookingId) {
        try {
          // Only update columns guaranteed to exist in live Supabase schema
          const { error: bookingErr } = await supabase
            .from('bookings')
            .update({ status: nextStatus })
            .eq('id', targetBookingId);
          if (bookingErr && (nextStatus === 'AWAITING_APPROVAL' || nextStatus === 'NEEDS_REVISIT')) {
            // Preserve IN_PROGRESS in DB if extended enum values aren't migrated yet
            await supabase
              .from('bookings')
              .update({ status: 'IN_PROGRESS' })
              .eq('id', targetBookingId);
          }
          const targetJobId = jobIndex !== -1 ? jobs[jobIndex].id : jobId;
          if (targetJobId) {
            await supabase
              .from('jobs')
              .update({ status: nextStatus, updated_at: now })
              .eq('id', targetJobId);
          }
        } catch (sbErr) {
          console.warn('Supabase UPDATE_STATUS warning:', sbErr);
        }
      }

      return NextResponse.json({
        success: true,
        job: jobIndex !== -1 ? jobs[jobIndex] : null,
      });
    }

    if (action === 'CLAIM_REQUEST') {
      const { crewId, crewEmail, crewName } = body;
      jobs[jobIndex].claim_requested_by = crewId;
      jobs[jobIndex].claim_status = 'PENDING';
      jobs[jobIndex].claim_requested_at = new Date().toISOString();
      jobs[jobIndex].claim_requester = {
        id: crewId,
        email: crewEmail || 'crew@fleetfoam.com',
        name: crewName || 'Crew Specialist',
        role: 'CREW',
        status: 'ACTIVE',
      };
      writeSharedJobs(jobs);
      return NextResponse.json({ success: true, job: jobs[jobIndex] });
    }

    if (action === 'CLAIM_ACCEPT') {
      const crewId = jobs[jobIndex].claim_requested_by;
      const crew = jobs[jobIndex].claim_requester;
      const currentJob = jobs[jobIndex];
      const conflictJob = crewId ? findCrewScheduleConflict(jobs, currentJob, crewId) : undefined;

      if (conflictJob) {
        return NextResponse.json(
          {
            error: `Crew Schedule Conflict: Cannot accept claim. Specialist is already assigned to another active job (${conflictJob.booking?.vehicle_make || 'Vehicle'} [Plate: ${conflictJob.booking?.vehicle_plate || 'N/A'}]) on ${currentJob.booking?.appointment_date} at ${currentJob.booking?.time_slot}.`,
            code: 'CREW_SCHEDULE_CONFLICT',
            conflictingJobId: conflictJob.id,
          },
          { status: 409 }
        );
      }

      jobs[jobIndex].assigned_to = crewId || undefined;
      jobs[jobIndex].assignee = crew || undefined;
      jobs[jobIndex].claim_status = 'ACCEPTED';
      jobs[jobIndex].updated_at = new Date().toISOString();
      writeSharedJobs(jobs);
      return NextResponse.json({ success: true, job: jobs[jobIndex] });
    }

    if (action === 'CLAIM_DENY') {
      jobs[jobIndex].claim_status = 'NONE';
      jobs[jobIndex].claim_requested_by = undefined;
      jobs[jobIndex].claim_requester = undefined;
      writeSharedJobs(jobs);
      return NextResponse.json({ success: true, job: jobs[jobIndex] });
    }

    if (action === 'DELETE_JOB') {
      const targetJob = jobIndex !== -1 ? jobs[jobIndex] : undefined;
      const targetBookingId = body.bookingId || targetJob?.booking_id;
      const targetJobId = jobId || targetJob?.id;

      const filtered = jobs.filter(
        (j) =>
          (!targetJobId || (j.id !== targetJobId && j.booking_id !== targetJobId)) &&
          (!targetBookingId || (j.booking_id !== targetBookingId && j.id !== targetBookingId))
      );
      writeSharedJobs(filtered);

      if (!isMockMode) {
        try {
          if (targetJobId) {
            await supabase.from('jobs').delete().eq('id', targetJobId);
          }
          if (targetBookingId) {
            await supabase.from('jobs').delete().eq('booking_id', targetBookingId);
            await supabase.from('bookings').delete().eq('id', targetBookingId);
          }
        } catch (sbErr) {
          console.warn('Supabase DELETE_JOB warning:', sbErr);
        }
      }

      return NextResponse.json({ success: true, count: filtered.length });
    }

    if (action === 'SYNC_ALL' && Array.isArray(body.jobs)) {
      writeSharedJobs(body.jobs);
      return NextResponse.json({ success: true, count: body.jobs.length });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
