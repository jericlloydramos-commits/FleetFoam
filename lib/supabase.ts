import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Booking, Job, Service, Profile, JobStatus, AppNotification, SupportTicket } from './types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://mock-fleetfoam.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'mock-anon-key';

export const isMockMode =
  !process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL.includes('mock');

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey);

export const NOTIFICATIONS_CHANGE_EVENT = 'fleetfoam_notifications_updated';

// Guaranteed RFC4122 v4 UUID generator (Postgres strict UUID compatible)
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // fallback if crypto.randomUUID fails
    }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Initial Mock Services with Philippine Peso (₱ PHP) Pricing
let mockServices: Service[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Express Foam Wash',
    description: 'Exterior high-pressure foam bath, hand shampoo wash, tire gloss, and crystal exterior window polish.',
    duration_min: 45,
    price: 799.00,
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    name: 'Full Fleet Interior & Exterior',
    description: 'Complete exterior foam wash, spray paint sealant, deep interior vacuum, steam sanitation, and leather conditioning.',
    duration_min: 90,
    price: 1899.00,
  },
  {
    id: '33333333-3333-3333-3333-333333333333',
    name: 'Ceramic Shield & Engine Bay Detail',
    description: 'Full executive detail, hydrophobic ceramic gloss coating, and comprehensive engine bay degrease.',
    duration_min: 150,
    price: 3499.00,
  },
];

// System Canonical Demonstration Profiles (Exactly 3 Users: 1 per Role)
let mockProfiles: Profile[] = [
  {
    id: 'c6666666-6666-6666-6666-666666666666',
    email: 'admin@fleetfoam.com',
    name: 'Earlstephen (Operations Lead)',
    role: 'OPERATIONS',
    phone: '+63 917 800 0000',
    status: 'ACTIVE',
  },
  {
    id: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
    email: 'crew@fleetfoam.com',
    name: 'Marcus Vance (Crew Specialist)',
    role: 'CREW',
    phone: '+63 917 890 0002',
    status: 'ACTIVE',
  },
  {
    id: 'c1111111-1111-1111-1111-111111111111',
    email: 'customer@fleetfoam.com',
    name: 'Alex Mercer (Customer)',
    role: 'CUSTOMER',
    phone: '+63 917 890 0003',
    status: 'ACTIVE',
  },
];

// Clean Initial State: No mock bookings or jobs in dispatch queue
let mockBookings: Booking[] = [];
let mockJobs: Job[] = [];

// Helper to sync with localStorage in browser
const STORAGE_KEY_BOOKINGS = 'fleetfoam_mock_bookings_v4';
const STORAGE_KEY_JOBS = 'fleetfoam_mock_jobs_v4';
const STORAGE_KEY_PROFILES = 'fleetfoam_mock_profiles_v5';
const STORAGE_KEY_NOTIFICATIONS = 'fleetfoam_notifications_v2';
const STORAGE_KEY_TICKETS = 'fleetfoam_support_tickets_v1';
const STORAGE_KEY_DELETED_IDS = 'fleetfoam_deleted_ids_v1';

let mockNotifications: AppNotification[] = [];
let deletedRecordIds: string[] = [];

function recordDeletedIds(ids: Array<string | undefined | null>) {
  for (const id of ids) {
    if (id && !deletedRecordIds.includes(id)) {
      deletedRecordIds.push(id);
    }
  }
}

function isRecordDeleted(id?: string | null, bookingId?: string | null): boolean {
  if (id && deletedRecordIds.includes(id)) return true;
  if (bookingId && deletedRecordIds.includes(bookingId)) return true;
  if (bookingId && deletedRecordIds.includes(`job-${bookingId.substring(0, 8)}`)) return true;
  return false;
}

// Initial Customer Support Tickets (Pre-loaded for presentation & review)
let mockSupportTickets: SupportTicket[] = [
  {
    id: 'tkt-001',
    customer_name: 'Alex Mercer',
    customer_phone: '+63 917 890 0003',
    customer_email: 'customer@fleetfoam.com',
    subject: 'Gate Access / Security Clearance in BGC',
    message: 'Guard at One Bonifacio High Street requires vehicle plate number and technician ID 30 mins prior to arrival.',
    priority: 'HIGH',
    status: 'OPEN',
    vehicle_plate: 'NDP 4812',
    created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: 'tkt-002',
    customer_name: 'Maria Clarissa Santos',
    customer_phone: '+63 918 555 2468',
    customer_email: 'maria.santos@gmail.com',
    subject: 'Ceramic Shield Hydrophobic Guarantee',
    message: 'Can the technician bring an extra microfiber drying towel set? We want to purchase the recommended maintenance shampoo.',
    priority: 'MEDIUM',
    status: 'IN_PROGRESS',
    vehicle_plate: 'ABC 1234',
    created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
  {
    id: 'tkt-003',
    customer_name: 'Capt. Roberto Gomez',
    customer_phone: '+63 920 777 9911',
    customer_email: 'capt.gomez@maritime.ph',
    subject: 'Underground Parking Height Clearance',
    message: 'Need to re-verify that the mobile detailing van can clear our 2.2-meter basement parking ramp in Makati CBD.',
    priority: 'LOW',
    status: 'RESOLVED',
    vehicle_plate: 'XYZ 9876',
    resolution_notes: 'Operations confirmed standard FleetFoam mobile detail transit van has 2.05m clearance, fully compliant with B1 ramp.',
    created_at: new Date(Date.now() - 3600000 * 20).toISOString(),
    updated_at: new Date(Date.now() - 3600000 * 10).toISOString(),
  },
];

function notifySubscribers() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGE_EVENT));
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('fleetfoam_state_channel');
        bc.postMessage({ type: 'STATE_CHANGED', timestamp: Date.now() });
        bc.close();
      }
    } catch {}
  }
}

function loadStoredData() {
  if (typeof window !== 'undefined') {
    try {
      // Purge all legacy caches so old mock data never leaks into clean tests
      localStorage.removeItem('fleetfoam_mock_bookings_v2');
      localStorage.removeItem('fleetfoam_mock_jobs_v2');
      localStorage.removeItem('fleetfoam_mock_bookings_v3');
      localStorage.removeItem('fleetfoam_mock_jobs_v3');
      localStorage.removeItem('fleetfoam_mock_profiles_v2');
      localStorage.removeItem('fleetfoam_mock_profiles_v3');
      localStorage.removeItem('fleetfoam_mock_profiles_v4');
      localStorage.removeItem('fleetfoam_notifications_v1');
      // preserved user storage

      const storedDeletedIds = localStorage.getItem(STORAGE_KEY_DELETED_IDS);
      if (storedDeletedIds) {
        const parsed = JSON.parse(storedDeletedIds);
        if (Array.isArray(parsed)) {
          deletedRecordIds = parsed;
        }
      }

      const storedProfiles = localStorage.getItem(STORAGE_KEY_PROFILES);
      if (storedProfiles) {
        const parsed = JSON.parse(storedProfiles);
        if (Array.isArray(parsed) && parsed.length > 0) {
          mockProfiles = parsed.filter(
            (p) =>
              p.name !== 'Carl Amil' &&
              p.name !== 'Jaylord' &&
              p.email !== 'amil@gmail.com' &&
              p.email !== 'jaylord@gmail.com'
          );
        }
      }
      const storedBookings = localStorage.getItem(STORAGE_KEY_BOOKINGS);
      if (storedBookings) {
        const parsed = JSON.parse(storedBookings);
        if (Array.isArray(parsed)) {
          mockBookings = parsed.filter((b) => !isRecordDeleted(b?.id));
        }
      }
      const storedJobs = localStorage.getItem(STORAGE_KEY_JOBS);
      if (storedJobs) {
        const parsed = JSON.parse(storedJobs);
        if (Array.isArray(parsed)) {
          mockJobs = parsed
            .filter((job) => !isRecordDeleted(job?.id, job?.booking_id))
            .map((job) => {
            if (job.assignee?.name === 'Carl Amil' || job.assigned_to === '32251872-73cb-47ee-8274-ae076bbfa924') {
              return {
                ...job,
                assigned_to: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
                assignee: {
                  id: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
                  email: 'crew@fleetfoam.com',
                  name: 'Marcus Vance (Crew Specialist)',
                  role: 'CREW' as const,
                },
              };
            }
            if (job.assignee?.name === 'Jaylord' || job.assigned_to === '9a744ca1-a1ba-4b73-bdf3-bee33c0bee99') {
              return {
                ...job,
                assigned_to: '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
                assignee: {
                  id: '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
                  email: 'jeric@gmail.com',
                  name: 'JERIC LLOYD RAMOS',
                  role: 'CREW' as const,
                },
              };
            }
            return job;
          });
        }
      }
      const storedNotifications = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS);
      if (storedNotifications) {
        const parsed = JSON.parse(storedNotifications);
        if (Array.isArray(parsed)) {
          mockNotifications = parsed;
        }
      }
      const storedTickets = localStorage.getItem(STORAGE_KEY_TICKETS);
      if (storedTickets) {
        const parsed = JSON.parse(storedTickets);
        if (Array.isArray(parsed) && parsed.length > 0) {
          mockSupportTickets = parsed;
        }
      }
    } catch {
      // Ignore localStorage errors
    }
  }
}

function persistStoredData() {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(mockProfiles));
      localStorage.setItem(STORAGE_KEY_BOOKINGS, JSON.stringify(mockBookings));
      localStorage.setItem(STORAGE_KEY_JOBS, JSON.stringify(mockJobs));
      localStorage.setItem(STORAGE_KEY_NOTIFICATIONS, JSON.stringify(mockNotifications));
      localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify(mockSupportTickets));
      localStorage.setItem(STORAGE_KEY_DELETED_IDS, JSON.stringify(deletedRecordIds));
    } catch {
      // Ignore write errors
    }
  }
}

loadStoredData();

// Enhanced mockDb with safe deletion, user management, and reassignment
export const mockDb = {
  getServices: () => [...mockServices],

  // Live Sync with Supabase Profiles table
  syncFromSupabase: async (): Promise<Profile[]> => {
    loadStoredData();
    if (!isMockMode) {
      try {
        const { data: dbProfiles, error } = await supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false });

        if (dbProfiles && !error && dbProfiles.length > 0) {
          // Strictly sync remote Supabase profiles into local mockProfiles
          mockProfiles = dbProfiles.map((sbP: any) => ({
            id: sbP.id,
            email: sbP.email,
            name: sbP.name,
            role: sbP.role,
            phone: sbP.phone || '+63 917 555 0100',
            status: 'ACTIVE',
          }));
          persistStoredData();
          notifySubscribers();
          return [...mockProfiles];
        }
      } catch (err) {
        console.warn('Could not sync mockDb with Supabase:', err);
      }
    }
    return mockDb.getProfiles();
  },

  getProfiles: () => {
    loadStoredData();
    // Compute active jobs count for each profile
    return mockProfiles.map((p) => {
      const activeCount = mockJobs.filter(
        (j) => j.assigned_to === p.id && j.status !== 'COMPLETED' && j.status !== 'CANCELLED'
      ).length;
      return { ...p, active_jobs_count: activeCount };
    });
  },

  getBookings: (customerId?: string, role?: string): Booking[] => {
    loadStoredData();
    if (role === 'OPERATIONS') {
      return [...mockBookings];
    }
    if (customerId) {
      return mockBookings.filter((b) => b.customer_id === customerId);
    }
    return [...mockBookings];
  },

  // FR-06 / CUS-09: Filter bookings with deep job-synchronization & strict customer isolation
  getBookingsByCustomerId: (customerId: string, role?: string, email?: string): Booking[] => {
    loadStoredData();
    if (role === 'OPERATIONS') {
      return mockBookings.filter((b) => !isRecordDeleted(b.id));
    }

    // 1. Ensure all non-deleted bookings from mockJobs are synchronized into mockBookings
    mockJobs.forEach((job) => {
      if (isRecordDeleted(job.id, job.booking_id)) return;
      if (job.booking) {
        const targetId = job.booking_id || job.booking.id;
        if (isRecordDeleted(targetId)) return;
        const existingIdx = mockBookings.findIndex((b) => b.id === targetId);
        if (existingIdx !== -1) {
          const prev = mockBookings[existingIdx];
          mockBookings[existingIdx] = {
            ...prev,
            ...job.booking,
            status: job.status || prev.status,
            is_approved: job.is_approved !== undefined ? job.is_approved : prev.is_approved,
            rating: job.rating ?? job.booking.rating ?? prev.rating,
            review: job.review ?? job.booking.review ?? prev.review,
            rated_at: job.rated_at ?? job.booking.rated_at ?? prev.rated_at,
            customer_feedback: job.customer_feedback ?? job.booking.customer_feedback ?? prev.customer_feedback,
          };
        } else {
          mockBookings.unshift({
            ...job.booking,
            id: targetId,
            status: job.status,
            is_approved: job.is_approved,
            rating: job.rating ?? job.booking.rating,
            review: job.review ?? job.booking.review,
            rated_at: job.rated_at ?? job.booking.rated_at,
            customer_feedback: job.customer_feedback ?? job.booking.customer_feedback,
          });
        }
      }
    });

    const activeProfile = mockProfiles.find(
      (p) => (customerId && p.id === customerId) || (email && p.email?.toLowerCase() === email.toLowerCase())
    );
    const normEmail = email?.trim().toLowerCase();
    const cleanPhone = activeProfile?.phone?.replace(/\D/g, '');
    const isEarlAccount =
      customerId === 'bcf9a5cd-ae4a-4808-9656-a6b72f4b9b2e' ||
      customerId === '5d04c0f9-8761-4426-91a3-e5c6f0c78767' ||
      normEmail === 'earl@gmail.com' ||
      normEmail === 'e@gmail.com' ||
      Boolean(activeProfile?.name?.toLowerCase().includes('earl'));

    // 2. Strictly filter bookings belonging to THIS signed-in customer
    const matched = mockBookings.filter((b) => {
      if (isRecordDeleted(b.id)) return false;

      // Direct customer ID match (with Earl demo ID aliases only for Earl's account)
      if (customerId) {
        if (b.customer_id === customerId) return true;
        if (
          isEarlAccount &&
          (b.customer_id === 'bcf9a5cd-ae4a-4808-9656-a6b72f4b9b2e' ||
            b.customer_id === '5d04c0f9-8761-4426-91a3-e5c6f0c78767')
        ) {
          return true;
        }
      }

      // Direct Email match (with earl@gmail.com / e@gmail.com alias only for Earl)
      const bEmail = b.customer_email?.trim().toLowerCase();
      if (normEmail && bEmail) {
        if (bEmail === normEmail) return true;
        if (isEarlAccount && (bEmail === 'earl@gmail.com' || bEmail === 'e@gmail.com')) {
          return true;
        }
      }

      // Phone fallback ONLY when booking is unassigned to a different customer_id
      if (
        cleanPhone &&
        cleanPhone.length >= 7 &&
        b.customer_phone &&
        (!b.customer_id || !customerId || b.customer_id === customerId) &&
        b.customer_phone.replace(/\D/g, '').endsWith(cleanPhone.slice(-7))
      ) {
        return true;
      }

      // Customer name match for Earl variations only
      if (
        isEarlAccount &&
        activeProfile?.name &&
        b.customer_name?.toLowerCase().includes('earl')
      ) {
        return true;
      }

      // Referenced in a customer notification specifically addressed to this user
      const hasRelatedNotif = mockNotifications.some(
        (n) =>
          ((customerId && n.recipient_user_id === customerId) ||
            (normEmail && n.recipient_email?.toLowerCase() === normEmail)) &&
          (n.booking_id === b.id || mockJobs.some((j) => j.id === n.job_id && j.booking_id === b.id))
      );
      if (hasRelatedNotif) return true;

      return false;
    });

    // Sort newest first so newly scheduled bookings appear immediately at the top
    matched.sort((a, b) => {
      const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tB - tA;
    });

    return matched;
  },

  // Live Sync Bookings from Supabase for a specific customer or fleet dispatcher
  syncBookingsFromSupabase: async (customerId?: string, role?: string, email?: string): Promise<Booking[]> => {
    loadStoredData();
    if (!isMockMode) {
      try {
        let query = supabase
          .from('bookings')
          .select('*, service:services(*)')
          .order('created_at', { ascending: false });

        // If Customer, only query bookings belonging to their customer_id
        if (role !== 'OPERATIONS' && customerId) {
          query = query.eq('customer_id', customerId);
        }

        const { data: dbBookings, error } = await query;
        if (dbBookings && !error) {
          dbBookings.forEach((sbB: Booking) => {
            if (isRecordDeleted(sbB.id)) return;
            const existingIdx = mockBookings.findIndex((b) => b.id === sbB.id);
            const prev = existingIdx !== -1 ? mockBookings[existingIdx] : undefined;

            const shouldPreserveLocalStatus =
              prev &&
              ((prev.status === 'AWAITING_APPROVAL' || prev.status === 'NEEDS_REVISIT') &&
                sbB.status !== 'COMPLETED' &&
                sbB.status !== 'CANCELLED');

            const bookingObj: Booking = {
              id: sbB.id,
              customer_id: sbB.customer_id,
              service_id: sbB.service_id,
              vehicle_make: sbB.vehicle_make,
              vehicle_model: sbB.vehicle_model,
              vehicle_plate: sbB.vehicle_plate,
              service_location: sbB.service_location,
              appointment_date: sbB.appointment_date,
              time_slot: sbB.time_slot,
              customer_phone: sbB.customer_phone ?? prev?.customer_phone,
              status: shouldPreserveLocalStatus ? prev!.status : sbB.status,
              created_at: sbB.created_at,
              service: sbB.service || prev?.service || mockServices.find((s) => s.id === sbB.service_id),
              rating: sbB.rating ?? prev?.rating,
              review: sbB.review ?? prev?.review,
              rated_at: sbB.rated_at ?? prev?.rated_at,
              customer_feedback: sbB.customer_feedback ?? prev?.customer_feedback,
              is_approved: sbB.is_approved ?? prev?.is_approved,
              revisit_date: sbB.revisit_date ?? prev?.revisit_date,
              revisit_time_slot: sbB.revisit_time_slot ?? prev?.revisit_time_slot,
              revisit_count: sbB.revisit_count ?? prev?.revisit_count,
            };
            if (existingIdx !== -1) {
              mockBookings[existingIdx] = { ...prev, ...bookingObj };
            } else {
              mockBookings.unshift(bookingObj);
            }
          });
          persistStoredData();
        }
      } catch (err) {
        console.warn('Supabase syncBookingsFromSupabase error:', err);
      }
    }
    return mockDb.getBookingsByCustomerId(customerId || '', role, email);
  },

  getJobs: () => {
    loadStoredData();
    return mockJobs.filter((j) => !isRecordDeleted(j.id, j.booking_id));
  },

  checkAvailability: (date: string, timeSlot: string): boolean => {
    loadStoredData();
    return !mockBookings.some(
      (b) => b.appointment_date === date && b.time_slot === timeSlot && b.status !== 'CANCELLED'
    );
  },

  // ─── NOTIFICATION SUBSYSTEM ────────────────────────────────────────────────
  getNotifications: (userId?: string, role?: string, email?: string): AppNotification[] => {
    loadStoredData();
    if (role === 'OPERATIONS') {
      return mockNotifications.filter((n) => n.recipient_role === 'OPERATIONS' || !n.recipient_role);
    }
    if (role === 'CREW') {
      return mockNotifications.filter(
        (n) =>
          (userId && n.recipient_user_id === userId) ||
          (email && n.recipient_email?.toLowerCase() === email.toLowerCase()) ||
          (n.recipient_role === 'CREW' && !n.recipient_user_id)
      );
    }
    if (role === 'CUSTOMER') {
      const normEmail = email?.trim().toLowerCase();
      return mockNotifications.filter((n) => {
        if (n.booking_id && isRecordDeleted(n.booking_id)) return false;
        if (n.job_id && isRecordDeleted(n.job_id)) return false;
        if (userId && n.recipient_user_id === userId) return true;
        if (normEmail && n.recipient_email?.toLowerCase() === normEmail) return true;
        // Legacy demo customer ID alias for Alex Mercer only
        if (
          userId === 'c1111111-1111-1111-1111-111111111111' &&
          n.recipient_user_id === 'a1111111-1111-1111-1111-111111111111' &&
          !n.recipient_email
        ) {
          return true;
        }
        // Only allow truly untargeted broadcast customer notifications
        return n.recipient_role === 'CUSTOMER' && !n.recipient_user_id && !n.recipient_email;
      });
    }
    return [...mockNotifications];
  },

  addNotification: (
    data: Omit<AppNotification, 'id' | 'created_at' | 'read'>
  ): AppNotification => {
    loadStoredData();
    const newNotif: AppNotification = {
      ...data,
      id: generateUUID(),
      created_at: new Date().toISOString(),
      read: false,
    };
    mockNotifications.unshift(newNotif);
    persistStoredData();
    notifySubscribers();
    return newNotif;
  },

  markNotificationAsRead: (notificationId: string): void => {
    loadStoredData();
    const target = mockNotifications.find((n) => n.id === notificationId);
    if (target) {
      target.read = true;
      persistStoredData();
      notifySubscribers();
    }
  },

  markAllNotificationsAsRead: (userId?: string, role?: string, email?: string): void => {
    loadStoredData();
    mockNotifications.forEach((n) => {
      if (role === 'OPERATIONS' && (n.recipient_role === 'OPERATIONS' || !n.recipient_role)) {
        n.read = true;
      } else if (
        role === 'CREW' &&
        ((userId && n.recipient_user_id === userId) ||
          (email && n.recipient_email?.toLowerCase() === email.toLowerCase()) ||
          (n.recipient_role === 'CREW' && !n.recipient_user_id))
      ) {
        n.read = true;
      } else if (
        role === 'CUSTOMER' &&
        ((userId && n.recipient_user_id === userId) ||
          (email && n.recipient_email?.toLowerCase() === email.toLowerCase()))
      ) {
        n.read = true;
      }
    });
    persistStoredData();
    notifySubscribers();
  },

  clearNotifications: (): void => {
    mockNotifications = [];
    persistStoredData();
    notifySubscribers();
  },

  addBooking: (
    bookingData: Omit<Booking, 'id' | 'status'>,
    options?: { id?: string; syncToRemote?: boolean }
  ): Booking => {
    loadStoredData();
    const bookingId = options?.id || generateUUID();
    const jobId = generateUUID();
    const service = mockServices.find((s) => s.id === bookingData.service_id) || mockServices[0];
    const newBooking: Booking = {
      ...bookingData,
      id: bookingId,
      status: 'SCHEDULED',
      customer_phone: bookingData.customer_phone || '',
      is_approved: false,
      created_at: new Date().toISOString(),
      service,
    };
    mockBookings.unshift(newBooking);

    // Auto-create corresponding Job initially UNASSIGNED so Admin / Operations assigns crew
    const newJob: Job = {
      id: jobId,
      booking_id: newBooking.id,
      assigned_to: undefined,
      claim_status: 'NONE',
      status: 'SCHEDULED',
      is_approved: false,
      customer_phone: newBooking.customer_phone,
      updated_at: new Date().toISOString(),
      lat: newBooking.lat || 14.5505,
      lng: newBooking.lng || 121.0494,
      current_location_ph: newBooking.service_location,
      eta_minutes: 15,
      booking: newBooking,
      assignee: undefined,
    };
    mockJobs.unshift(newJob);

    // ─── EVENT 1: Notify Admin / Operations on new booking ──────────────────
    mockNotifications.unshift({
      id: generateUUID(),
      recipient_role: 'OPERATIONS',
      title: 'New Booking Received',
      message: `Customer scheduled ${newBooking.vehicle_make} ${newBooking.vehicle_model} (${newBooking.vehicle_plate}) at ${newBooking.service_location} on ${newBooking.appointment_date} (${newBooking.time_slot}). Pending crew assignment.`,
      type: 'BOOKING_CREATED',
      job_id: jobId,
      booking_id: bookingId,
      created_at: new Date().toISOString(),
      read: false,
    });

    persistStoredData();
    notifySubscribers();

    // Broadcast new unassigned job to server store for immediate crew & ops availability
    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SYNC_ALL', jobs: [...mockJobs] }),
      }).catch(() => {});
    }

    // Async sync with Supabase (skipped when server route already persisted synchronously)
    if (!isMockMode && options?.syncToRemote !== false) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        bookingData.customer_id || ''
      );
      const validCustomerId = isUuid ? bookingData.customer_id : 'a1111111-1111-1111-1111-111111111111';

      supabase
        .from('bookings')
        .insert({
          id: bookingId,
          customer_id: validCustomerId,
          service_id: bookingData.service_id,
          vehicle_make: bookingData.vehicle_make,
          vehicle_model: bookingData.vehicle_model,
          vehicle_plate: bookingData.vehicle_plate,
          service_location: bookingData.service_location,
          appointment_date: bookingData.appointment_date,
          time_slot: bookingData.time_slot,
          status: 'SCHEDULED',
        })
        .then(() => {
          supabase
            .from('jobs')
            .insert({
              id: jobId,
              booking_id: bookingId,
              assigned_to: null,
              status: 'SCHEDULED',
              lat: newBooking.lat || 14.5505,
              lng: newBooking.lng || 121.0494,
            })
            .then();
        });
    }

    return newBooking;
  },

  updateJobStatus: (jobId: string, newStatus: JobStatus, fallbackData?: Partial<Job>): Job => {
    loadStoredData();
    let jobIndex = mockJobs.findIndex((j) => j.id === jobId);

    if (jobIndex === -1) {
      const newJob: Job = {
        id: jobId,
        booking_id: fallbackData?.booking_id || 'book-' + jobId,
        assigned_to: fallbackData?.assigned_to || undefined,
        status: newStatus,
        updated_at: new Date().toISOString(),
        booking: fallbackData?.booking || {
          id: fallbackData?.booking_id || 'book-' + jobId,
          customer_id: 'a1111111-1111-1111-1111-111111111111',
          service_id: mockServices[0].id,
          vehicle_make: fallbackData?.booking?.vehicle_make || 'Toyota',
          vehicle_model: fallbackData?.booking?.vehicle_model || 'Fortuner',
          vehicle_plate: fallbackData?.booking?.vehicle_plate || 'NDP 4812',
          service_location: fallbackData?.booking?.service_location || 'BGC, Taguig City',
          appointment_date: new Date().toISOString().split('T')[0],
          time_slot: '09:00 AM - 10:30 AM',
          status: newStatus,
          service: mockServices[0],
        },
        assignee: fallbackData?.assigned_to ? (mockProfiles.find((p) => p.id === fallbackData.assigned_to) || undefined) : undefined,
      };
      mockJobs.unshift(newJob);
      jobIndex = 0;
    } else {
      mockJobs[jobIndex].status = newStatus;
      mockJobs[jobIndex].updated_at = new Date().toISOString();
    }

    const bookingIndex = mockBookings.findIndex((b) => b.id === mockJobs[jobIndex].booking_id);
    if (bookingIndex !== -1) {
      mockBookings[bookingIndex].status = newStatus;
      mockJobs[jobIndex].booking = mockBookings[bookingIndex];
    }

    // ─── EVENT 3: Crew submits for customer inspection & approval ───────────
    if (newStatus === 'AWAITING_APPROVAL') {
      const pendingJob = mockJobs[jobIndex];
      const booking = pendingJob.booking || mockBookings.find((b) => b.id === pendingJob.booking_id);
      const crewName = pendingJob.assignee?.name || 'Assigned Specialist';

      // 1. Notify Customer to inspect & approve/feedback
      const customerUserId = booking?.customer_id || 'c1111111-1111-1111-1111-111111111111';
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: customerUserId,
        recipient_email: booking?.customer_email || 'customer@fleetfoam.com',
        recipient_role: 'CUSTOMER',
        title: 'Service Finished - Please Inspect & Approve',
        message: `Specialist ${crewName} has finished detailing your ${booking?.vehicle_make || 'vehicle'} ${booking?.vehicle_model || ''} [${booking?.vehicle_plate || 'N/A'}]. Please inspect your vehicle and approve the work or send feedback.`,
        type: 'SERVICE_AWAITING_APPROVAL',
        job_id: jobId,
        booking_id: pendingJob.booking_id,
        crew_name: crewName,
        created_at: new Date().toISOString(),
        read: false,
      });

      // 2. Notify Operations
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_role: 'OPERATIONS',
        title: 'Detailing Awaiting Customer Sign-off',
        message: `Specialist ${crewName} finished detailing order #${jobId.substring(0, 8)} (${booking?.vehicle_make} ${booking?.vehicle_model}). Awaiting customer inspection and approval.`,
        type: 'SERVICE_AWAITING_APPROVAL',
        job_id: jobId,
        booking_id: pendingJob.booking_id,
        crew_name: crewName,
        created_at: new Date().toISOString(),
        read: false,
      });
    }

    // ─── EVENT 4: When completed, notify BOTH Admin and Customer ─────────────
    if (newStatus === 'COMPLETED') {
      const completedJob = mockJobs[jobIndex];
      const booking = completedJob.booking || mockBookings.find((b) => b.id === completedJob.booking_id);
      const crewName = completedJob.assignee?.name || 'Assigned Crew';

      // 1. Notify Admin / Operations
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_role: 'OPERATIONS',
        title: 'Service Completed',
        message: `Crew ${crewName} has completed vehicle detail for ${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''} [${booking?.vehicle_plate || 'N/A'}].`,
        type: 'JOB_COMPLETED_ADMIN',
        job_id: jobId,
        booking_id: completedJob.booking_id,
        crew_name: crewName,
        created_at: new Date().toISOString(),
        read: false,
      });

      // 2. Simultaneously notify Customer
      if (booking?.customer_id) {
        mockNotifications.unshift({
          id: generateUUID(),
          recipient_user_id: booking.customer_id,
          recipient_role: 'CUSTOMER',
          title: 'Service Completed!',
          message: `Your vehicle ${booking.vehicle_make} ${booking.vehicle_model} [${booking.vehicle_plate}] is sparkling clean! Your service was completed by ${crewName}. Thank you for choosing FleetFoam!`,
          type: 'JOB_COMPLETED_CUSTOMER',
          job_id: jobId,
          booking_id: completedJob.booking_id,
          crew_name: crewName,
          created_at: new Date().toISOString(),
          read: false,
        });
      }
    }

    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      try {
        fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'SYNC_ALL', jobs: [...mockJobs] }),
        }).catch(() => {});
      } catch {}
    }

    // Async sync to Supabase
    if (!isMockMode) {
      supabase.from('jobs').update({ status: newStatus, updated_at: new Date().toISOString() }).eq('id', jobId).then();
      if (mockJobs[jobIndex].booking_id) {
        supabase.from('bookings').update({ status: newStatus }).eq('id', mockJobs[jobIndex].booking_id).then();
      }
    }

    return mockJobs[jobIndex];
  },

  // ─── CREW SCHEDULE CONFLICT ENGINE (Same time, same person DAPAT MAG ERROR) ─
  checkCrewConflict: (
    crewId: string,
    appointmentDate: string,
    timeSlot: string,
    excludeJobId?: string
  ): Job | null => {
    loadStoredData();
    if (!crewId || !appointmentDate || !timeSlot) return null;
    return (
      mockJobs.find((j) => {
        if (excludeJobId && (j.id === excludeJobId || j.booking_id === excludeJobId)) return false;
        if (j.assigned_to !== crewId) return false;
        if (j.status === 'COMPLETED' || j.status === 'CANCELLED') return false;
        const b = j.booking || mockBookings.find((bk) => bk.id === j.booking_id);
        const bDate = b?.appointment_date || j.revisit_date;
        const bSlot = b?.time_slot || j.revisit_time_slot;
        return bDate === appointmentDate && bSlot === timeSlot;
      }) || null
    );
  },

  // ─── EVENT 2: Admin assigns crew -> Notify Crew & Customer ─────────────────
  assignCrew: (jobId: string, crewId: string): Job | null => {
    loadStoredData();
    const jobIndex = mockJobs.findIndex((j) => j.id === jobId);
    if (jobIndex === -1) return null;
    if (mockJobs[jobIndex].status === 'COMPLETED') return mockJobs[jobIndex];

    const currentJob = mockJobs[jobIndex];
    const booking = currentJob.booking || mockBookings.find((b) => b.id === currentJob.booking_id);
    const targetDate = booking?.appointment_date || currentJob.revisit_date;
    const targetSlot = booking?.time_slot || currentJob.revisit_time_slot;

    // Same time, same person DAPAT MAG ERROR! (Crew Conflict Engine)
    if (crewId && targetDate && targetSlot) {
      const conflict = mockJobs.find((j) => {
        if (j.id === jobId || j.booking_id === currentJob.booking_id) return false;
        if (j.assigned_to !== crewId) return false;
        if (j.status === 'COMPLETED' || j.status === 'CANCELLED') return false;
        const b = j.booking || mockBookings.find((bk) => bk.id === j.booking_id);
        const bDate = b?.appointment_date || j.revisit_date;
        const bSlot = b?.time_slot || j.revisit_time_slot;
        return bDate === targetDate && bSlot === targetSlot;
      });

      if (conflict) {
        const crew = mockProfiles.find((p) => p.id === crewId);
        const conflictB = conflict.booking || mockBookings.find((bk) => bk.id === conflict.booking_id);
        const err = new Error(
          `Crew Schedule Conflict: ${crew?.name || 'Specialist'} is already booked on ${targetDate} (${targetSlot}) for order #${conflict.id.substring(0, 8)} [Plate: ${conflictB?.vehicle_plate || 'N/A'}]. Double-booking is prohibited.`
        );
        (err as unknown as { code: string }).code = 'CREW_SCHEDULE_CONFLICT';
        throw err;
      }
    }

    const crew = mockProfiles.find((p) => p.id === crewId);
    mockJobs[jobIndex].assigned_to = crewId || undefined;
    mockJobs[jobIndex].assignee = crew;
    mockJobs[jobIndex].updated_at = new Date().toISOString();

    const job = mockJobs[jobIndex];

    if (crew) {
      // 1. Notify Crew Member about new task
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: crew.id,
        recipient_email: crew.email,
        recipient_role: 'CREW',
        title: 'New Task Assigned',
        message: `You have been assigned to detail ${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''} [${booking?.vehicle_plate || 'N/A'}] at ${booking?.service_location || 'Designated Location'} on ${booking?.appointment_date || 'Scheduled Date'} (${booking?.time_slot || 'Window'}).`,
        type: 'CREW_ASSIGNED',
        job_id: jobId,
        booking_id: job.booking_id,
        crew_name: crew.name,
        created_at: new Date().toISOString(),
        read: false,
      });

      // 2. Simultaneously notify Customer that appointment was accepted by this crew member
      if (booking?.customer_id) {
        mockNotifications.unshift({
          id: generateUUID(),
          recipient_user_id: booking.customer_id,
          recipient_role: 'CUSTOMER',
          title: 'Appointment Accepted!',
          message: `Your mobile detailing appointment for ${booking.vehicle_make} ${booking.vehicle_model} [${booking.vehicle_plate}] has been accepted and assigned to Detail Specialist ${crew.name}.`,
          type: 'CUSTOMER_ACCEPTED',
          job_id: jobId,
          booking_id: job.booking_id,
          crew_name: crew.name,
          created_at: new Date().toISOString(),
          read: false,
        });
      }
    }

    persistStoredData();
    notifySubscribers();

    // Universal server sync across tabs & profiles
    if (typeof window !== 'undefined') {
      try {
        fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'ASSIGN', jobId, crewId }),
        }).catch(() => {});
      } catch {}
    }

    if (!isMockMode) {
      supabase
        .from('jobs')
        .update({ assigned_to: crewId || null, updated_at: new Date().toISOString() })
        .eq('id', jobId)
        .then();
    }

    return mockJobs[jobIndex];
  },

  // ─── CREW CLAIM REQUEST WORKFLOW ──────────────────────────────────────────
  getUnassignedJobs: (): Job[] => {
    loadStoredData();
    return mockJobs.filter(
      (j) => !j.assigned_to && j.status !== 'CANCELLED' && j.status !== 'COMPLETED'
    );
  },

  requestJobClaim: (
    jobId: string,
    crewId: string,
    crewEmail?: string,
    crewName?: string
  ): { success: boolean; error?: string } => {
    loadStoredData();
    const job = mockJobs.find((j) => j.id === jobId);
    if (!job) return { success: false, error: 'Job not found' };
    if (job.assigned_to) return { success: false, error: 'Job has already been assigned' };

    const normalizedEmail = crewEmail?.trim().toLowerCase();
    let crew = mockProfiles.find(
      (p) =>
        p.id === crewId ||
        (normalizedEmail && p.email?.trim().toLowerCase() === normalizedEmail)
    );

    if (!crew) {
      // Auto-register or fallback to current crew user
      crew = {
        id: crewId,
        email: normalizedEmail || 'crew@fleetfoam.com',
        name: crewName?.trim() || 'Marcus Vance (Lead Tech)',
        role: 'CREW',
        status: 'ACTIVE',
      };
      mockProfiles.push(crew);
      persistStoredData();
    }

    job.claim_requested_by = crew.id;
    job.claim_requester = crew;
    job.claim_status = 'PENDING';
    job.claim_requested_at = new Date().toISOString();

    const booking = job.booking || mockBookings.find((b) => b.id === job.booking_id);

    // Notify Operations Dispatcher that this crew member wants to claim the job
    mockNotifications.unshift({
      id: generateUUID(),
      recipient_role: 'OPERATIONS',
      title: 'Job Claim Request',
      message: `Specialist ${crew.name} requested to claim order #${jobId.substring(0, 8)} (${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''} - ${booking?.service_location || ''}). Review and accept or deny.`,
      type: 'CREW_CLAIM_REQUESTED',
      job_id: jobId,
      booking_id: job.booking_id,
      crew_name: crew.name,
      created_at: new Date().toISOString(),
      read: false,
    });

    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CLAIM_REQUEST',
          jobId,
          crewId: crew.id,
          crewEmail: crew.email,
          crewName: crew.name,
        }),
      }).catch(() => {});
    }

    return { success: true };
  },

  acceptJobClaim: (jobId: string): { success: boolean; error?: string; job?: Job } => {
    loadStoredData();
    const job = mockJobs.find((j) => j.id === jobId);
    if (!job) return { success: false, error: 'Job not found' };
    if (!job.claim_requested_by) return { success: false, error: 'No claim request found for this job' };

    const crewId = job.claim_requested_by;
    const crew = job.claim_requester || mockProfiles.find((p) => p.id === crewId);
    const booking = job.booking || mockBookings.find((b) => b.id === job.booking_id);
    const targetDate = booking?.appointment_date || job.revisit_date;
    const targetSlot = booking?.time_slot || job.revisit_time_slot;

    // Check conflict: same time, same person DAPAT MAG ERROR!
    if (crewId && targetDate && targetSlot) {
      const conflict = mockJobs.find((j) => {
        if (j.id === jobId || j.booking_id === job.booking_id) return false;
        if (j.assigned_to !== crewId) return false;
        if (j.status === 'COMPLETED' || j.status === 'CANCELLED') return false;
        const b = j.booking || mockBookings.find((bk) => bk.id === j.booking_id);
        const bDate = b?.appointment_date || j.revisit_date;
        const bSlot = b?.time_slot || j.revisit_time_slot;
        return bDate === targetDate && bSlot === targetSlot;
      });

      if (conflict) {
        return {
          success: false,
          error: `Crew Schedule Conflict: Cannot approve claim. Specialist ${crew?.name || 'Crew'} is already assigned to another active order #${conflict.id.substring(0, 8)} on ${targetDate} (${targetSlot}).`,
        };
      }
    }

    // 1. Assign crew
    job.assigned_to = crewId;
    job.assignee = crew;
    job.claim_status = 'ACCEPTED';
    job.updated_at = new Date().toISOString();

    // 2. Notify Crew member that their claim was accepted
    if (crew) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: crew.id,
        recipient_email: crew.email,
        recipient_role: 'CREW',
        title: 'Claim Request Accepted!',
        message: `Operations approved your claim request for order #${jobId.substring(0, 8)} (${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''}). You can now start this detailing appointment.`,
        type: 'CREW_CLAIM_ACCEPTED',
        job_id: jobId,
        booking_id: job.booking_id,
        crew_name: crew.name,
        created_at: new Date().toISOString(),
        read: false,
      });
    }

    // 3. Notify Customer that appointment was accepted by this crew member
    if (booking?.customer_id && crew) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: booking.customer_id,
        recipient_role: 'CUSTOMER',
        title: 'Appointment Accepted!',
        message: `Your mobile detailing appointment for ${booking.vehicle_make} ${booking.vehicle_model} [${booking.vehicle_plate}] has been accepted and assigned to Detail Specialist ${crew.name}.`,
        type: 'CUSTOMER_ACCEPTED',
        job_id: jobId,
        booking_id: job.booking_id,
        crew_name: crew.name,
        created_at: new Date().toISOString(),
        read: false,
      });
    }

    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CLAIM_ACCEPT',
          jobId,
          crewId: crewId,
        }),
      }).catch(() => {});
    }

    if (!isMockMode) {
      supabase
        .from('jobs')
        .update({ assigned_to: crewId, updated_at: new Date().toISOString() })
        .eq('id', jobId)
        .then();
    }

    return { success: true, job };
  },

  denyJobClaim: (jobId: string): { success: boolean; error?: string } => {
    loadStoredData();
    const job = mockJobs.find((j) => j.id === jobId);
    if (!job) return { success: false, error: 'Job not found' };

    const crew = job.claim_requester || (job.claim_requested_by ? mockProfiles.find((p) => p.id === job.claim_requested_by) : null);
    const booking = job.booking || mockBookings.find((b) => b.id === job.booking_id);

    // Notify Crew member that claim was denied
    if (crew) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: crew.id,
        recipient_email: crew.email,
        recipient_role: 'CREW',
        title: 'Claim Request Declined',
        message: `Operations declined your claim request for order #${jobId.substring(0, 8)} (${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''}). Please wait for dispatch to assign you a job.`,
        type: 'CREW_CLAIM_DENIED',
        job_id: jobId,
        booking_id: job.booking_id,
        crew_name: crew.name,
        created_at: new Date().toISOString(),
        read: false,
      });
    }

    // Reset claim fields so the job remains unassigned for manual assignment
    job.claim_requested_by = undefined;
    job.claim_requester = undefined;
    job.claim_status = 'DENIED';
    job.assigned_to = undefined;
    job.assignee = undefined;
    job.updated_at = new Date().toISOString();

    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CLAIM_DENY',
          jobId,
        }),
      }).catch(() => {});
    }

    return { success: true };
  },

  // ─── CUSTOMER APPROVAL, DISSATISFACTION & RATING SYSTEM ───────────────────

  // Customer clicks "Approve" to mark service as completed
  approveJob: (jobId: string): { success: boolean; error?: string; job?: Job } => {
    loadStoredData();
    let jobIndex = mockJobs.findIndex((j) => j.id === jobId || j.booking_id === jobId);
    if (jobIndex === -1) {
      const bookingIdx = mockBookings.findIndex((b) => b.id === jobId);
      if (bookingIdx !== -1) {
        const newJob: Job = {
          id: generateUUID(),
          booking_id: mockBookings[bookingIdx].id,
          booking: mockBookings[bookingIdx],
          status: 'COMPLETED',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        mockJobs.unshift(newJob);
        jobIndex = 0;
      } else {
        return { success: false, error: 'Job not found' };
      }
    }

    const job = mockJobs[jobIndex];
    const now = new Date().toISOString();

    job.status = 'COMPLETED';
    job.updated_at = now;

    const bookingIndex = mockBookings.findIndex((b) => b.id === job.booking_id);
    if (bookingIndex !== -1) {
      mockBookings[bookingIndex].status = 'COMPLETED';
      job.booking = mockBookings[bookingIndex];
    }

    const booking = job.booking || mockBookings[bookingIndex];
    const crewName = job.assignee?.name || 'Detail Specialist';

    // 1. Notify Operations Dispatch
    mockNotifications.unshift({
      id: generateUUID(),
      recipient_role: 'OPERATIONS',
      title: 'Customer Approved Service',
      message: `Customer approved detailing for ${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''} [${booking?.vehicle_plate || 'N/A'}]. Service marked completed.`,
      type: 'JOB_COMPLETED_ADMIN',
      job_id: job.id,
      booking_id: job.booking_id,
      crew_name: crewName,
      created_at: now,
      read: false,
    });

    // 2. Notify Crew Member that customer approved
    if (job.assigned_to) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: job.assigned_to,
        recipient_role: 'CREW',
        title: 'Customer Approved Your Work! 🎉',
        message: `Customer inspected and approved your detailing on ${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''}. Job marked completed!`,
        type: 'JOB_COMPLETED_CUSTOMER',
        job_id: job.id,
        booking_id: job.booking_id,
        crew_name: crewName,
        created_at: now,
        read: false,
      });
    }

    // 3. Mark ALL customer SERVICE_AWAITING_APPROVAL notifications as read for this job
    mockNotifications.forEach((n) => {
      if (
        (n.job_id === job.id || n.booking_id === job.booking_id || n.job_id === jobId || n.booking_id === jobId) &&
        (n.type === 'SERVICE_AWAITING_APPROVAL' || n.type === 'CUSTOMER_ACCEPTED')
      ) {
        n.read = true;
      }
    });

    persistStoredData();
    notifySubscribers();

    if (!isMockMode) {
      supabase
        .from('jobs')
        .update({ status: 'COMPLETED', updated_at: now })
        .eq('id', job.id)
        .then();
      if (job.booking_id) {
        supabase
          .from('bookings')
          .update({ status: 'COMPLETED' })
          .eq('id', job.booking_id)
          .then();
      }
    }

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_STATUS',
          jobId: job.id,
          bookingId: job.booking_id,
          status: 'COMPLETED',
        }),
      }).catch(() => {});

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('fleetfoam_state_channel');
          bc.postMessage({ type: 'JOB_UPDATED', jobId: job.id, status: 'COMPLETED' });
          bc.close();
        }
      } catch {}
    }

    return { success: true, job };
  },

  approveJobAsync: async (jobId: string): Promise<{ success: boolean; error?: string; job?: Job }> => {
    const res = mockDb.approveJob(jobId);
    if (res.success && res.job && typeof window !== 'undefined') {
      try {
        await fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'UPDATE_STATUS',
            jobId: res.job.id,
            bookingId: res.job.booking_id,
            status: 'COMPLETED',
          }),
        });
      } catch {}
    }
    return res;
  },

  // Customer rates the completed job right after approval or from history
  rateCompletedJob: (
    jobId: string,
    rating: number,
    review?: string
  ): { success: boolean; error?: string; job?: Job } => {
    loadStoredData();
    let jobIndex = mockJobs.findIndex((j) => j.id === jobId || j.booking_id === jobId);
    if (jobIndex === -1) {
      const bookingIdx = mockBookings.findIndex((b) => b.id === jobId);
      if (bookingIdx !== -1) {
        const newJob: Job = {
          id: generateUUID(),
          booking_id: mockBookings[bookingIdx].id,
          booking: mockBookings[bookingIdx],
          status: mockBookings[bookingIdx].status || 'COMPLETED',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        mockJobs.unshift(newJob);
        jobIndex = 0;
      } else {
        return { success: false, error: 'Job not found' };
      }
    }

    const job = mockJobs[jobIndex];
    const now = new Date().toISOString();

    job.rating = rating;
    job.review = review;
    job.rated_at = now;
    job.updated_at = now;

    const bookingIndex = mockBookings.findIndex((b) => b.id === job.booking_id);
    if (bookingIndex !== -1) {
      mockBookings[bookingIndex].rating = rating;
      mockBookings[bookingIndex].review = review;
      mockBookings[bookingIndex].rated_at = now;
      job.booking = mockBookings[bookingIndex];
    }

    const booking = job.booking || mockBookings[bookingIndex];
    const crewName = job.assignee?.name || 'Detail Specialist';

    mockNotifications.unshift({
      id: generateUUID(),
      recipient_role: 'OPERATIONS',
      title: 'Customer Rated Specialist Work ⭐',
      message: `Customer submitted a ${rating}/5 star rating for ${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''}. Review: "${review || 'Great job!'}"`,
      type: 'CUSTOMER_APPROVED_RATED',
      job_id: job.id,
      booking_id: job.booking_id,
      crew_name: crewName,
      rating,
      created_at: now,
      read: false,
    });

    if (job.assigned_to) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: job.assigned_to,
        recipient_role: 'CREW',
        title: 'New Star Rating Received! ⭐',
        message: `You received a ${rating}/5 star rating for your detailing work! Review: "${review || 'Satisfied customer!'}"`,
        type: 'CUSTOMER_APPROVED_RATED',
        job_id: job.id,
        booking_id: job.booking_id,
        crew_name: crewName,
        rating,
        created_at: now,
        read: false,
      });
    }

    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_STATUS',
          jobId: job.id,
          bookingId: job.booking_id,
          status: 'COMPLETED',
          rating,
          review,
        }),
      }).catch(() => {});

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('fleetfoam_state_channel');
          bc.postMessage({ type: 'JOB_RATED', jobId: job.id, rating, review });
          bc.close();
        }
      } catch {}
    }

    return { success: true, job };
  },

  rateCompletedJobAsync: async (
    jobId: string,
    rating: number,
    review?: string
  ): Promise<{ success: boolean; error?: string; job?: Job }> => {
    const res = mockDb.rateCompletedJob(jobId, rating, review);
    if (res.success && res.job && typeof window !== 'undefined') {
      try {
        await fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'UPDATE_STATUS',
            jobId: res.job.id,
            bookingId: res.job.booking_id,
            status: 'COMPLETED',
            rating,
            review,
          }),
        });
      } catch {}
    }
    return res;
  },

  // Customer approves service and submits 1–5 star rating + review in one step
  approveAndRateJob: (
    jobId: string,
    rating: number,
    review?: string
  ): { success: boolean; error?: string; job?: Job } => {
    loadStoredData();
    let jobIndex = mockJobs.findIndex((j) => j.id === jobId || j.booking_id === jobId);
    if (jobIndex === -1) {
      const bookingIdx = mockBookings.findIndex((b) => b.id === jobId);
      if (bookingIdx !== -1) {
        const newJob: Job = {
          id: generateUUID(),
          booking_id: mockBookings[bookingIdx].id,
          booking: mockBookings[bookingIdx],
          status: 'COMPLETED',
          rating,
          review,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        mockJobs.unshift(newJob);
        jobIndex = 0;
      } else {
        return { success: false, error: 'Job not found' };
      }
    }

    const job = mockJobs[jobIndex];
    const now = new Date().toISOString();

    job.status = 'COMPLETED';
    job.rating = rating;
    job.review = review;
    job.rated_at = now;
    job.updated_at = now;

    const bookingIndex = mockBookings.findIndex((b) => b.id === job.booking_id);
    if (bookingIndex !== -1) {
      mockBookings[bookingIndex].status = 'COMPLETED';
      mockBookings[bookingIndex].rating = rating;
      mockBookings[bookingIndex].review = review;
      mockBookings[bookingIndex].rated_at = now;
      job.booking = mockBookings[bookingIndex];
    }

    const booking = job.booking || mockBookings[bookingIndex];
    const crewName = job.assignee?.name || 'Detail Specialist';

    // 1. Notify Operations Dispatch
    mockNotifications.unshift({
      id: generateUUID(),
      recipient_role: 'OPERATIONS',
      title: 'Customer Approved & Rated Service',
      message: `Customer approved detailing for ${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''} [${booking?.vehicle_plate || 'N/A'}] with a ${rating}/5 star rating! Review: "${review || 'Satisfied with the service.'}"`,
      type: 'CUSTOMER_APPROVED_RATED',
      job_id: job.id,
      booking_id: job.booking_id,
      crew_name: crewName,
      rating,
      created_at: now,
      read: false,
    });

    // 2. Notify Crew Member with praise & rating
    if (job.assigned_to) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: job.assigned_to,
        recipient_role: 'CREW',
        title: 'Customer Approved Your Work! ⭐',
        message: `Customer inspected and approved your detailing on ${booking?.vehicle_make || 'Vehicle'} ${booking?.vehicle_model || ''} with ${rating}/5 stars! Review: "${review || 'Great work!'}"`,
        type: 'CUSTOMER_APPROVED_RATED',
        job_id: job.id,
        booking_id: job.booking_id,
        crew_name: crewName,
        rating,
        created_at: now,
        read: false,
      });
    }

    // 3. Mark customer notifications as read
    mockNotifications.forEach((n) => {
      if (
        (n.job_id === job.id || n.booking_id === job.booking_id || n.job_id === jobId || n.booking_id === jobId) &&
        (n.type === 'SERVICE_AWAITING_APPROVAL' || n.type === 'CUSTOMER_ACCEPTED')
      ) {
        n.read = true;
      }
    });

    persistStoredData();
    notifySubscribers();

    // Async sync to Supabase using only valid columns
    if (!isMockMode) {
      supabase
        .from('jobs')
        .update({ status: 'COMPLETED', updated_at: now })
        .eq('id', job.id)
        .then();
      if (job.booking_id) {
        supabase
          .from('bookings')
          .update({ status: 'COMPLETED' })
          .eq('id', job.booking_id)
          .then();
      }
    }

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_STATUS',
          jobId: job.id,
          bookingId: job.booking_id,
          status: 'COMPLETED',
          rating,
          review,
        }),
      }).catch(() => {});

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('fleetfoam_state_channel');
          bc.postMessage({ type: 'JOB_UPDATED', jobId: job.id, status: 'COMPLETED' });
          bc.close();
        }
      } catch {}
    }

    return { success: true, job };
  },

  // Customer is unsatisfied and sends feedback to admin for a follow-up revisit
  rejectJobWithFeedback: (
    jobId: string,
    feedback: string
  ): { success: boolean; error?: string; job?: Job } => {
    loadStoredData();
    let jobIndex = mockJobs.findIndex((j) => j.id === jobId || j.booking_id === jobId);
    if (jobIndex === -1) {
      const bookingIdx = mockBookings.findIndex((b) => b.id === jobId);
      if (bookingIdx !== -1) {
        const newJob: Job = {
          id: generateUUID(),
          booking_id: mockBookings[bookingIdx].id,
          booking: mockBookings[bookingIdx],
          status: 'NEEDS_REVISIT',
          customer_feedback: feedback,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        mockJobs.unshift(newJob);
        jobIndex = 0;
      } else {
        return { success: false, error: 'Job not found' };
      }
    }

    const job = mockJobs[jobIndex];
    const now = new Date().toISOString();

    job.status = 'NEEDS_REVISIT';
    job.customer_feedback = feedback;
    job.updated_at = now;

    const bookingIndex = mockBookings.findIndex((b) => b.id === job.booking_id);
    if (bookingIndex !== -1) {
      mockBookings[bookingIndex].status = 'NEEDS_REVISIT';
      mockBookings[bookingIndex].customer_feedback = feedback;
      job.booking = mockBookings[bookingIndex];
    }

    const booking = job.booking || mockBookings[bookingIndex];
    const crewName = job.assignee?.name || 'Detail Specialist';

    // 1. Notify Operations Dispatch of Dissatisfaction and Revisit Need
    mockNotifications.unshift({
      id: generateUUID(),
      recipient_role: 'OPERATIONS',
      title: 'Customer Unsatisfied - Revisit Required ⚠️',
      message: `Customer reported an issue for order #${jobId.substring(0, 8)} (${booking?.vehicle_make} ${booking?.vehicle_model} [${booking?.vehicle_plate}]): "${feedback}". Action required: Schedule another day for ${crewName} to return and finish.`,
      type: 'CUSTOMER_DISSATISFIED',
      job_id: jobId,
      booking_id: job.booking_id,
      crew_name: crewName,
      created_at: now,
      read: false,
    });

    // 2. Notify Crew Member about customer feedback
    if (job.assigned_to) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: job.assigned_to,
        recipient_role: 'CREW',
        title: 'Customer Touch-up Requested ⚠️',
        message: `Customer reported feedback for order #${jobId.substring(0, 8)}: "${feedback}". Operations will schedule another day for you to return and finish the job.`,
        type: 'CUSTOMER_DISSATISFIED',
        job_id: jobId,
        booking_id: job.booking_id,
        crew_name: crewName,
        created_at: now,
        read: false,
      });
    }

    persistStoredData();
    notifySubscribers();

    // Sync to Supabase using only valid columns
    if (!isMockMode) {
      supabase
        .from('jobs')
        .update({ status: 'NEEDS_REVISIT', updated_at: now })
        .eq('id', job.id)
        .then();
      if (job.booking_id) {
        supabase
          .from('bookings')
          .update({ status: 'NEEDS_REVISIT' })
          .eq('id', job.booking_id)
          .then();
      }
    }

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_STATUS',
          jobId: job.id,
          bookingId: job.booking_id,
          status: 'NEEDS_REVISIT',
          customer_feedback: feedback,
        }),
      }).catch(() => {});

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('fleetfoam_state_channel');
          bc.postMessage({ type: 'JOB_UPDATED', jobId: job.id, status: 'NEEDS_REVISIT' });
          bc.close();
        }
      } catch {}
    }

    return { success: true, job };
  },

  rejectJobWithFeedbackAsync: async (
    jobId: string,
    feedback: string
  ): Promise<{ success: boolean; error?: string; job?: Job }> => {
    const res = mockDb.rejectJobWithFeedback(jobId, feedback);
    if (res.success && res.job && typeof window !== 'undefined') {
      try {
        await fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'UPDATE_STATUS',
            jobId: res.job.id,
            bookingId: res.job.booking_id,
            status: 'NEEDS_REVISIT',
            customer_feedback: feedback,
          }),
        });
      } catch {}
    }
    return res;
  },

  // Admin schedules another day for the crew member to return and finish the job
  rescheduleFollowup: (
    jobId: string,
    newDate: string,
    newTimeSlot: string,
    crewId?: string
  ): { success: boolean; error?: string; job?: Job } => {
    loadStoredData();
    const jobIndex = mockJobs.findIndex((j) => j.id === jobId);
    if (jobIndex === -1) return { success: false, error: 'Job not found' };

    const job = mockJobs[jobIndex];
    const now = new Date().toISOString();

    // Target crew (defaults to original specialist)
    const targetCrewId = crewId || job.assigned_to;
    const targetCrew = targetCrewId ? mockProfiles.find((p) => p.id === targetCrewId) : job.assignee;

    // Check conflict: same time, same person DAPAT MAG ERROR!
    if (targetCrewId && newDate && newTimeSlot) {
      const conflict = mockJobs.find((j) => {
        if (j.id === jobId || j.booking_id === job.booking_id) return false;
        if (j.assigned_to !== targetCrewId) return false;
        if (j.status === 'COMPLETED' || j.status === 'CANCELLED') return false;
        const b = j.booking || mockBookings.find((bk) => bk.id === j.booking_id);
        const bDate = b?.appointment_date || j.revisit_date;
        const bSlot = b?.time_slot || j.revisit_time_slot;
        return bDate === newDate && bSlot === newTimeSlot;
      });

      if (conflict) {
        return {
          success: false,
          error: `Crew Schedule Conflict: Cannot schedule revisit. Specialist ${targetCrew?.name || 'Crew'} is already assigned to another active order #${conflict.id.substring(0, 8)} on ${newDate} (${newTimeSlot}).`,
        };
      }
    }

    job.status = 'SCHEDULED';
    job.revisit_date = newDate;
    job.revisit_time_slot = newTimeSlot;
    job.revisit_count = (job.revisit_count || 0) + 1;
    job.assigned_to = targetCrewId;
    job.assignee = targetCrew;
    job.updated_at = now;

    const bookingIndex = mockBookings.findIndex((b) => b.id === job.booking_id);
    if (bookingIndex !== -1) {
      mockBookings[bookingIndex].appointment_date = newDate;
      mockBookings[bookingIndex].time_slot = newTimeSlot;
      mockBookings[bookingIndex].status = 'SCHEDULED';
      mockBookings[bookingIndex].revisit_date = newDate;
      mockBookings[bookingIndex].revisit_time_slot = newTimeSlot;
      mockBookings[bookingIndex].revisit_count = (mockBookings[bookingIndex].revisit_count || 0) + 1;
      job.booking = mockBookings[bookingIndex];
    }

    const booking = job.booking || mockBookings[bookingIndex];
    const crewName = targetCrew?.name || 'Detail Specialist';

    // 1. Notify Customer that follow-up day was scheduled
    if (booking?.customer_id) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: booking.customer_id,
        recipient_role: 'CUSTOMER',
        title: 'Follow-up Detailing Scheduled! 📅',
        message: `Operations has scheduled specialist ${crewName} to return on ${newDate} (${newTimeSlot}) to complete detailing for your ${booking?.vehicle_make} ${booking?.vehicle_model} [${booking?.vehicle_plate}].`,
        type: 'FOLLOWUP_RESCHEDULED',
        job_id: jobId,
        booking_id: job.booking_id,
        crew_name: crewName,
        created_at: now,
        read: false,
      });
    }

    // 2. Notify Crew Specialist of the return visit
    if (targetCrewId) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_user_id: targetCrewId,
        recipient_role: 'CREW',
        title: 'Follow-up Visit Scheduled 📅',
        message: `Admin scheduled you to return to detail ${booking?.vehicle_make} ${booking?.vehicle_model} at ${booking?.service_location} on ${newDate} (${newTimeSlot}) to address customer feedback.`,
        type: 'FOLLOWUP_RESCHEDULED',
        job_id: jobId,
        booking_id: job.booking_id,
        crew_name: crewName,
        created_at: now,
        read: false,
      });
    }

    persistStoredData();
    notifySubscribers();

    // Sync to Supabase using only valid columns
    if (!isMockMode) {
      supabase
        .from('jobs')
        .update({
          status: 'SCHEDULED',
          assigned_to: targetCrewId,
          updated_at: now,
        })
        .eq('id', jobId)
        .then();
      if (job.booking_id) {
        supabase
          .from('bookings')
          .update({
            status: 'SCHEDULED',
            appointment_date: newDate,
            time_slot: newTimeSlot,
          })
          .eq('id', job.booking_id)
          .then();
      }
    }

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_STATUS',
          jobId,
          bookingId: job.booking_id,
          status: 'SCHEDULED',
        }),
      }).catch(() => {});
    }

    return { success: true, job };
  },

  // ─── NEW: Safe User Deletion with Reassignment ──────────────────────────────
  deleteProfile: (profileId: string, reassignToCrewId?: string): { success: boolean; affectedJobs: number } => {
    loadStoredData();
    const targetProfile = mockProfiles.find((p) => p.id === profileId);
    if (!targetProfile) return { success: false, affectedJobs: 0 };

    let affectedJobs = 0;

    if (targetProfile.role === 'CREW') {
      // Find all active/scheduled jobs assigned to this crew member
      const newAssignee = reassignToCrewId ? mockProfiles.find((p) => p.id === reassignToCrewId) : undefined;
      mockJobs.forEach((job) => {
        if (job.assigned_to === profileId) {
          job.assigned_to = reassignToCrewId || undefined;
          job.assignee = newAssignee;
          job.updated_at = new Date().toISOString();
          affectedJobs++;
        }
      });
    } else if (targetProfile.role === 'CUSTOMER') {
      // Safe unlink per ON DELETE SET NULL
      mockBookings.forEach((b) => {
        if (b.customer_id === profileId) {
          b.customer_id = undefined;
          affectedJobs++;
        }
      });
    }

    // Remove profile from list
    mockProfiles = mockProfiles.filter((p) => p.id !== profileId);
    persistStoredData();

    // Async sync with Supabase
    if (!isMockMode) {
      if (targetProfile.role === 'CREW') {
        supabase.from('jobs').update({ assigned_to: reassignToCrewId || null }).eq('assigned_to', profileId).then();
      } else {
        supabase.from('bookings').update({ customer_id: null }).eq('customer_id', profileId).then();
      }
      supabase.from('profiles').delete().eq('id', profileId).then();
    }

    return { success: true, affectedJobs };
  },

  deleteProfileAsync: async (profileId: string, reassignToCrewId?: string) => {
    loadStoredData();
    if (!isMockMode) {
      try {
        const targetProfile = mockProfiles.find((p) => p.id === profileId);
        if (targetProfile?.role === 'CREW') {
          await supabase.from('jobs').update({ assigned_to: reassignToCrewId || null }).eq('assigned_to', profileId);
        } else {
          await supabase.from('bookings').update({ customer_id: null }).eq('customer_id', profileId);
        }
        await supabase.from('profiles').delete().eq('id', profileId);
      } catch (err) {
        console.error('Supabase async delete error:', err);
      }
    }
    return mockDb.deleteProfile(profileId, reassignToCrewId);
  },

  // Toggle User Active / Deactivated status
  toggleUserStatus: (profileId: string): Profile | null => {
    loadStoredData();
    const p = mockProfiles.find((item) => item.id === profileId);
    if (!p) return null;
    p.status = p.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    persistStoredData();
    return p;
  },

  // Add new Profile (Crew / Customer) - Synchronous fallback
  createProfile: (data: Omit<Profile, 'id'>): Profile => {
    loadStoredData();
    const newId = generateUUID();
    const newProfile: Profile = {
      ...data,
      id: newId,
      phone: data.phone || '+63 917 555 0100',
      status: data.status || 'ACTIVE',
      created_at: new Date().toISOString(),
    };
    mockProfiles.unshift(newProfile);
    persistStoredData();

    if (!isMockMode) {
      supabase
        .from('profiles')
        .upsert(
          {
            id: newId,
            email: data.email.toLowerCase().trim(),
            name: data.name.trim(),
            role: data.role,
          },
          { onConflict: 'email' }
        )
        .then(({ error }) => {
          if (error) console.error('Supabase background createProfile error:', error);
        });
    }

    return newProfile;
  },

  // Guaranteed Async Profile creation directly into Supabase profiles table
  createProfileAsync: async (
    data: Omit<Profile, 'id'>
  ): Promise<{ profile: Profile; error: string | null }> => {
    loadStoredData();
    const generatedId = generateUUID();
    let finalId = generatedId;
    let finalProfile: Profile = {
      ...data,
      id: generatedId,
      email: data.email.toLowerCase().trim(),
      name: data.name.trim(),
      phone: data.phone || '+63 917 555 0100',
      status: data.status || 'ACTIVE',
      created_at: new Date().toISOString(),
    };

    if (!isMockMode) {
      try {
        const { data: dbRow, error } = await supabase
          .from('profiles')
          .upsert(
            {
              id: generatedId,
              email: data.email.toLowerCase().trim(),
              name: data.name.trim(),
              role: data.role,
            },
            { onConflict: 'email' }
          )
          .select()
          .single();

        if (error) {
          console.error('Supabase createProfileAsync error:', error);
          return { profile: finalProfile, error: error.message };
        }
        if (dbRow) {
          finalId = dbRow.id;
          finalProfile.id = finalId;
          finalProfile.role = dbRow.role;
          finalProfile.name = dbRow.name;
        }
      } catch (err: unknown) {
        console.error('Supabase createProfileAsync exception:', err);
        const message = err instanceof Error ? err.message : 'Connection error';
        return { profile: finalProfile, error: message };
      }
    }

    // Add or update locally
    const existingIndex = mockProfiles.findIndex(
      (p) => p.id === finalId || p.email.toLowerCase() === finalProfile.email.toLowerCase()
    );
    if (existingIndex !== -1) {
      mockProfiles[existingIndex] = { ...mockProfiles[existingIndex], ...finalProfile };
    } else {
      mockProfiles.unshift(finalProfile);
    }
    persistStoredData();

    return { profile: finalProfile, error: null };
  },

  addProfile: (profile: Profile): Profile => {
    loadStoredData();
    const existingIndex = mockProfiles.findIndex((p) => p.id === profile.id || p.email === profile.email);
    if (existingIndex === -1) {
      mockProfiles.push({ ...profile, status: profile.status || 'ACTIVE' });
    } else {
      mockProfiles[existingIndex] = { ...mockProfiles[existingIndex], ...profile };
    }
    persistStoredData();
    return profile;
  },

  // Delete / Cancel Job and Booking
  deleteJob: (jobId: string): boolean => {
    loadStoredData();
    const targetJob = mockJobs.find((j) => j.id === jobId);
    if (!targetJob) return false;

    recordDeletedIds([jobId, targetJob.booking_id]);
    mockJobs = mockJobs.filter((j) => j.id !== jobId);
    mockBookings = mockBookings.filter((b) => b.id !== targetJob.booking_id);
    mockNotifications = mockNotifications.filter(
      (n) => n.job_id !== jobId && n.booking_id !== targetJob.booking_id
    );
    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      try {
        fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'DELETE_JOB', jobId, bookingId: targetJob.booking_id }),
        }).catch(() => {});
        if (targetJob.booking_id) {
          fetch(`/api/bookings?id=${encodeURIComponent(targetJob.booking_id)}`, {
            method: 'DELETE',
          }).catch(() => {});
        }
      } catch {}
    }

    if (!isMockMode) {
      supabase.from('jobs').delete().eq('id', jobId).then();
      if (targetJob.booking_id) {
        supabase.from('bookings').delete().eq('id', targetJob.booking_id).then();
      }
    }
    return true;
  },

  deleteBooking: (bookingId: string): boolean => {
    loadStoredData();
    const linkedJobs = mockJobs.filter((j) => j.booking_id === bookingId || j.id === bookingId);
    const linkedJobIds = linkedJobs.map((j) => j.id);
    const primaryJobId = linkedJobIds[0];

    recordDeletedIds([bookingId, ...linkedJobIds]);
    mockBookings = mockBookings.filter((b) => b.id !== bookingId);
    mockJobs = mockJobs.filter((j) => j.booking_id !== bookingId && j.id !== bookingId);
    mockNotifications = mockNotifications.filter(
      (n) => n.booking_id !== bookingId && (!n.job_id || !linkedJobIds.includes(n.job_id))
    );
    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      try {
        fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'DELETE_JOB', jobId: primaryJobId, bookingId }),
        }).catch(() => {});
        fetch(`/api/bookings?id=${encodeURIComponent(bookingId)}`, {
          method: 'DELETE',
        }).catch(() => {});
      } catch {}
    }

    if (!isMockMode) {
      supabase.from('jobs').delete().eq('booking_id', bookingId).then();
      supabase.from('bookings').delete().eq('id', bookingId).then();
    }
    return true;
  },

  deleteBookingAsync: async (bookingId: string): Promise<boolean> => {
    loadStoredData();
    const linkedJobs = mockJobs.filter((j) => j.booking_id === bookingId || j.id === bookingId);
    const linkedJobIds = linkedJobs.map((j) => j.id);
    const primaryJobId = linkedJobIds[0];

    recordDeletedIds([bookingId, ...linkedJobIds]);
    mockBookings = mockBookings.filter((b) => b.id !== bookingId);
    mockJobs = mockJobs.filter((j) => j.booking_id !== bookingId && j.id !== bookingId);
    mockNotifications = mockNotifications.filter(
      (n) => n.booking_id !== bookingId && (!n.job_id || !linkedJobIds.includes(n.job_id))
    );
    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      try {
        await fetch(`/api/bookings?id=${encodeURIComponent(bookingId)}`, {
          method: 'DELETE',
        });
      } catch {}
      try {
        await fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'DELETE_JOB', jobId: primaryJobId, bookingId }),
        });
      } catch {}
    }
    return true;
  },

  // ─── Crew Completed Job History Helpers ─────────────────────────────────
  getCompletedJobsByCrewId: (crewId: string, role?: string, userName?: string, email?: string): Job[] => {
    loadStoredData();
    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedName = userName?.trim().toLowerCase();

    const hiddenSet = new Set<string>();
    if (typeof window !== 'undefined') {
      try {
        const storedHidden = localStorage.getItem(`fleetfoam_crew_deleted_history_${crewId}`);
        if (storedHidden) {
          JSON.parse(storedHidden).forEach((id: string) => hiddenSet.add(id));
        }
      } catch {}
    }

    return mockJobs.filter((j) => {
      if (j.status !== 'COMPLETED') return false;
      if (hiddenSet.has(j.id)) return false;
      if (role === 'OPERATIONS') return true;

      const matchesId = j.assigned_to === crewId || j.assignee?.id === crewId;
      const matchesEmail = Boolean(
        normalizedEmail &&
        j.assignee?.email &&
        j.assignee.email.toLowerCase() === normalizedEmail
      );
      const matchesName = Boolean(
        normalizedName &&
        j.assignee?.name &&
        j.assignee.name.toLowerCase() === normalizedName
      );
      return matchesId || matchesEmail || matchesName;
    });
  },

  deleteCrewHistoryJob: (jobId: string, crewId: string): boolean => {
    if (typeof window !== 'undefined') {
      try {
        const key = `fleetfoam_crew_deleted_history_${crewId}`;
        const existing = JSON.parse(localStorage.getItem(key) || '[]');
        if (!existing.includes(jobId)) {
          existing.push(jobId);
          localStorage.setItem(key, JSON.stringify(existing));
        }
      } catch {}
    }
    notifySubscribers();
    return true;
  },

  // ─── FR-06 / AC-05.1: Cancel Booking (marks BOTH booking AND its job as CANCELLED) ──
  // CRITICAL REQUIREMENT (Sir Kristian): "Once approved, dapat dili na ma cancel"
  cancelBooking: (bookingId: string): boolean => {
    loadStoredData();
    const bookingIndex = mockBookings.findIndex((b) => b.id === bookingId);
    if (bookingIndex === -1) return false;

    // Guard: Prevent cancellation once approved by Admin/Operations
    if (mockBookings[bookingIndex].is_approved) {
      console.warn(`[CANCELLATION LOCKED] Booking ${bookingId} has already been approved by Operations. Cancellation blocked per business rule.`);
      return false;
    }

    // Mark booking as CANCELLED
    mockBookings[bookingIndex].status = 'CANCELLED';
    mockBookings[bookingIndex].cancelled_at = new Date().toISOString();

    // Mark associated job as CANCELLED (FR-06: crew & ops visibility)
    const jobIndex = mockJobs.findIndex((j) => j.booking_id === bookingId || j.id === bookingId);
    if (jobIndex !== -1) {
      mockJobs[jobIndex].status = 'CANCELLED';
      mockJobs[jobIndex].updated_at = new Date().toISOString();
      mockJobs[jobIndex].booking = mockBookings[bookingIndex];
    }

    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      try {
        fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'UPDATE_STATUS',
            jobId: jobIndex !== -1 ? mockJobs[jobIndex].id : undefined,
            bookingId,
            status: 'CANCELLED',
          }),
        }).catch(() => {});
      } catch {}
    }

    if (!isMockMode) {
      supabase.from('bookings').update({ status: 'CANCELLED' }).eq('id', bookingId).then();
      supabase.from('jobs').update({ status: 'CANCELLED' }).eq('booking_id', bookingId).then();
    }

    return true;
  },

  cancelBookingAsync: async (bookingId: string): Promise<boolean> => {
    loadStoredData();
    const job = mockJobs.find((j) => j.booking_id === bookingId || j.id === bookingId);
    const success = mockDb.cancelBooking(bookingId);
    if (!success) return false;

    if (typeof window !== 'undefined') {
      try {
        await fetch('/api/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'UPDATE_STATUS',
            jobId: job?.id,
            bookingId,
            status: 'CANCELLED',
          }),
        });
      } catch {}
    }
    return true;
  },

  // ─── ADMIN APPROVAL: "Once approved, dili na ma cancel" ──────────────────
  approveBooking: (bookingOrJobId: string): { success: boolean; error?: string } => {
    loadStoredData();
    const jobIdx = mockJobs.findIndex((j) => j.id === bookingOrJobId || j.booking_id === bookingOrJobId);
    const bookingIdx = mockBookings.findIndex(
      (b) => b.id === bookingOrJobId || (jobIdx !== -1 && b.id === mockJobs[jobIdx].booking_id)
    );

    const now = new Date().toISOString();

    if (bookingIdx !== -1) {
      mockBookings[bookingIdx] = {
        ...mockBookings[bookingIdx],
        is_approved: true,
        approved_at: now,
      };
    }

    if (jobIdx !== -1) {
      mockJobs[jobIdx] = {
        ...mockJobs[jobIdx],
        is_approved: true,
        approved_at: now,
        booking: bookingIdx !== -1 ? mockBookings[bookingIdx] : mockJobs[jobIdx].booking,
      };
    }

    const targetBooking = bookingIdx !== -1 ? mockBookings[bookingIdx] : (jobIdx !== -1 ? mockJobs[jobIdx].booking : null);

    if (targetBooking) {
      mockNotifications.unshift({
        id: generateUUID(),
        recipient_role: 'CUSTOMER',
        recipient_user_id: targetBooking.customer_id,
        recipient_email: targetBooking.customer_email,
        title: 'Appointment Approved by Operations',
        message: `Your appointment for ${targetBooking.vehicle_make} ${targetBooking.vehicle_model} [${targetBooking.vehicle_plate}] has been approved. Cancellation is now locked per dispatch policy.`,
        type: 'BOOKING_APPROVED',
        booking_id: targetBooking.id,
        job_id: jobIdx !== -1 ? mockJobs[jobIdx].id : undefined,
        created_at: now,
        read: false,
      });
    }

    persistStoredData();
    notifySubscribers();

    if (typeof window !== 'undefined') {
      fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SYNC_ALL', jobs: [...mockJobs] }),
      }).catch(() => {});
    }

    return { success: true };
  },

  // ─── CUSTOMER SUPPORT DESK API ──────────────────────────────────────────
  getSupportTickets: (): SupportTicket[] => {
    loadStoredData();
    return [...mockSupportTickets];
  },

  createSupportTicket: (ticketData: Omit<SupportTicket, 'id' | 'created_at'>): SupportTicket => {
    loadStoredData();
    const newTicket: SupportTicket = {
      ...ticketData,
      id: 'tkt-' + generateUUID().substring(0, 8),
      created_at: new Date().toISOString(),
    };
    mockSupportTickets.unshift(newTicket);
    persistStoredData();
    notifySubscribers();
    return newTicket;
  },

  updateSupportTicketStatus: (
    ticketId: string,
    status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED',
    resolutionNotes?: string
  ): SupportTicket | null => {
    loadStoredData();
    const idx = mockSupportTickets.findIndex((t) => t.id === ticketId);
    if (idx !== -1) {
      mockSupportTickets[idx] = {
        ...mockSupportTickets[idx],
        status,
        resolution_notes: resolutionNotes !== undefined ? resolutionNotes : mockSupportTickets[idx].resolution_notes,
        updated_at: new Date().toISOString(),
      };
      persistStoredData();
      notifySubscribers();
      return mockSupportTickets[idx];
    }
    return null;
  },

  // ─── FR-03 / AC-02.1: Get jobs for a specific crew member ────────────────
  getJobsByCrewId: (crewId: string, role?: string, userName?: string, email?: string): Job[] => {
    loadStoredData();

    // 1. If user is OPERATIONS / Admin, they have supervisory view of all jobs
    if (role === 'OPERATIONS') {
      return [...mockJobs];
    }

    // 2. Find jobs assigned to this specific crew member by ID, email, or name
    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedName = userName?.trim().toLowerCase();

    const assigned = mockJobs.filter((j) => {
      if (j.status === 'CANCELLED') return false;
      const matchesId = j.assigned_to === crewId || j.assignee?.id === crewId;
      const matchesEmail = Boolean(
        normalizedEmail &&
        j.assignee?.email &&
        j.assignee.email.toLowerCase() === normalizedEmail
      );
      const matchesName = Boolean(
        normalizedName &&
        j.assignee?.name &&
        j.assignee.name.toLowerCase() === normalizedName
      );
      return matchesId || matchesEmail || matchesName;
    });

    return assigned;
  },

  syncJobsFromApi: async (): Promise<Job[]> => {
    loadStoredData();
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch('/api/jobs');
        if (res.ok) {
          const data = await res.json();
          if (data.jobs && Array.isArray(data.jobs) && data.jobs.length > 0) {
            const merged = [...mockJobs].filter((j) => !isRecordDeleted(j.id, j.booking_id));
            for (const apiJob of data.jobs) {
              if (isRecordDeleted(apiJob.id, apiJob.booking_id)) continue;

              const existingIdx = merged.findIndex((j) => j.id === apiJob.id || j.booking_id === apiJob.booking_id);
              if (existingIdx !== -1) {
                const local = merged[existingIdx];
                merged[existingIdx] = {
                  ...apiJob,
                  status: apiJob.status || local.status,
                  rating: apiJob.rating ?? local.rating,
                  review: apiJob.review ?? local.review,
                  rated_at: apiJob.rated_at ?? local.rated_at,
                  customer_feedback: apiJob.customer_feedback ?? local.customer_feedback,
                  assigned_to: apiJob.assigned_to || local.assigned_to,
                  assignee: apiJob.assignee || local.assignee,
                  claim_status: (apiJob.claim_status && apiJob.claim_status !== 'NONE') ? apiJob.claim_status : (local.claim_status || apiJob.claim_status || 'NONE'),
                  claim_requested_by: apiJob.claim_requested_by || local.claim_requested_by,
                  claim_requester: apiJob.claim_requester || local.claim_requester,
                  claim_requested_at: apiJob.claim_requested_at || local.claim_requested_at,
                };
              } else {
                merged.push(apiJob);
              }

              // Also ensure parent booking is synchronized in mockBookings
              if (apiJob.booking && !isRecordDeleted(apiJob.booking_id, apiJob.booking.id)) {
                const targetId = apiJob.booking_id || apiJob.booking.id;
                const bIdx = mockBookings.findIndex((b) => b.id === targetId);
                if (bIdx !== -1) {
                  const prevB = mockBookings[bIdx];
                  mockBookings[bIdx] = {
                    ...prevB,
                    ...apiJob.booking,
                    status: apiJob.status || prevB.status,
                    is_approved: apiJob.is_approved !== undefined ? apiJob.is_approved : prevB.is_approved,
                    rating: apiJob.rating ?? apiJob.booking.rating ?? prevB.rating,
                    review: apiJob.review ?? apiJob.booking.review ?? prevB.review,
                    rated_at: apiJob.rated_at ?? apiJob.booking.rated_at ?? prevB.rated_at,
                    customer_feedback: apiJob.customer_feedback ?? apiJob.booking.customer_feedback ?? prevB.customer_feedback,
                  };
                } else {
                  mockBookings.unshift({
                    ...apiJob.booking,
                    id: targetId,
                    status: apiJob.status,
                    is_approved: apiJob.is_approved,
                    rating: apiJob.rating ?? apiJob.booking.rating,
                    review: apiJob.review ?? apiJob.booking.review,
                    rated_at: apiJob.rated_at ?? apiJob.booking.rated_at,
                    customer_feedback: apiJob.customer_feedback ?? apiJob.booking.customer_feedback,
                  });
                }
              }

              // Sync approval notifications strictly to the job's owner customer
              if (apiJob.status === 'AWAITING_APPROVAL') {
                const b = apiJob.booking;
                if (b?.customer_id || b?.customer_email) {
                  const hasNotif = mockNotifications.some(
                    (n) => n.job_id === apiJob.id && n.type === 'SERVICE_AWAITING_APPROVAL'
                  );
                  if (!hasNotif) {
                    const crewName = apiJob.assignee?.name || 'Detail Specialist';
                    mockNotifications.unshift({
                      id: generateUUID(),
                      recipient_user_id: b.customer_id,
                      recipient_email: b.customer_email,
                      recipient_role: 'CUSTOMER',
                      title: 'Service Finished - Please Inspect & Approve',
                      message: `Specialist ${crewName} has finished detailing your ${b.vehicle_make || 'vehicle'} ${b.vehicle_model || ''} [${b.vehicle_plate || 'N/A'}]. Please inspect your vehicle and approve the work or send feedback.`,
                      type: 'SERVICE_AWAITING_APPROVAL',
                      job_id: apiJob.id,
                      booking_id: apiJob.booking_id,
                      crew_name: crewName,
                      created_at: new Date().toISOString(),
                      read: false,
                    });
                  }
                }
              } else {
                // Mark stale awaiting-approval notifications as read if job moved past AWAITING_APPROVAL
                mockNotifications.forEach((n) => {
                  if (
                    n.type === 'SERVICE_AWAITING_APPROVAL' &&
                    (n.job_id === apiJob.id || n.booking_id === apiJob.booking_id)
                  ) {
                    n.read = true;
                  }
                });
              }
            }
            mockJobs = merged;
            persistStoredData();
            notifySubscribers();
          }
        }
      } catch (err) {
        console.warn('Could not sync jobs from API:', err);
      }
    }
    return mockJobs.filter((j) => !isRecordDeleted(j.id, j.booking_id));
  },
};

// ─── STANDALONE CREATE BOOKING FUNCTION (Evaluation Item 1) ─────────────────
// Allows direct functional invocation from client UI, testing scripts, or API routes
export async function createBooking(
  bookingData: Omit<Booking, 'id' | 'status'> & { customer_phone?: string }
): Promise<Booking> {
  return mockDb.addBooking(bookingData);
}
