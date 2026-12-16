import { NextRequest, NextResponse } from 'next/server';
import { supabase, isMockMode, mockDb } from '@/lib/supabase';
import { bookingApiSchema } from '@/lib/validations/booking';
import {
  upsertSharedJobFromBooking,
  removeSharedJobByBookingId,
} from '@/lib/server-jobs-store';

// GET /api/bookings - Fetch all bookings (or filter by customer_id or date)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get('customer_id');
    const date = searchParams.get('date');

    if (!isMockMode) {
      try {
        let query = supabase
          .from('bookings')
          .select('*, service:services(*)')
          .order('created_at', { ascending: false });

        if (customerId) {
          query = query.eq('customer_id', customerId);
        }
        if (date) {
          query = query.eq('appointment_date', date);
        }

        const { data: dbBookings, error } = await query;
        if (!error && dbBookings) {
          return NextResponse.json({ success: true, bookings: dbBookings }, { status: 200 });
        }
      } catch (err) {
        console.warn('Supabase fetch failed, falling back to mockDb:', err);
      }
    }

    const bookings = mockDb.getBookings(customerId || undefined);
    return NextResponse.json({ success: true, bookings }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/bookings - Create new booking with Zod runtime boundary and conflict check
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json();
    const parsed = bookingApiSchema.safeParse(rawBody);

    // 1. Validate required fields at Zod runtime boundary (HTTP 400 Bad Request)
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Missing or invalid booking fields: service_id, appointment_date, time_slot, and service_location are mandatory.',
          code: 'VALIDATION_ERROR',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const {
      customer_id,
      customer_phone,
      service_id,
      vehicle_make,
      vehicle_model,
      vehicle_plate,
      service_location,
      appointment_date,
      time_slot,
      status = 'SCHEDULED',
    } = parsed.data;

    // 2. Conflict detection check (Category 1.3: HTTP 409 Conflict)
    let isConflict = false;
    if (!isMockMode) {
      try {
        const { data: conflicts, error } = await supabase
          .from('bookings')
          .select('id')
          .eq('appointment_date', appointment_date)
          .eq('time_slot', time_slot)
          .neq('status', 'CANCELLED');

        if (!error && conflicts && conflicts.length > 0) {
          isConflict = true;
        }
      } catch (err) {
        console.warn('Supabase conflict check error, falling back to mockDb:', err);
      }
    }
    if (!isConflict) {
      const available = mockDb.checkAvailability(appointment_date, time_slot);
      if (!available) {
        isConflict = true;
      }
    }

    if (isConflict) {
      return NextResponse.json(
        {
          error: 'Conflict detected: Requested appointment slot is already reserved by another customer.',
          code: 'FTC-01',
        },
        { status: 409 }
      );
    }

    // 3. Insert into Supabase and/or mockDb
    let createdBooking: any = null;

    if (!isMockMode) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(customer_id || '');
        const validCustomerId = isUuid ? customer_id : 'c1111111-1111-1111-1111-111111111111';

        const { data, error } = await supabase.from('bookings').insert({
          customer_id: validCustomerId,
          service_id,
          vehicle_make: vehicle_make || 'Toyota',
          vehicle_model: vehicle_model || 'Fortuner',
          vehicle_plate: vehicle_plate || 'NBC 1234',
          service_location,
          customer_phone: customer_phone || null,
          appointment_date,
          time_slot,
          status,
        }).select().single();

        if (!error && data) {
          createdBooking = data;
        }
      } catch (err) {
        console.warn('Supabase insert failed, using memory fallback:', err);
      }
    }

    // Register with mockDb & shared server cache using the single canonical ID (never re-insert to Supabase)
    const localSaved = mockDb.addBooking(
      {
        customer_id: customer_id || 'c1111111-1111-1111-1111-111111111111',
        service_id,
        vehicle_make: vehicle_make || 'Toyota',
        vehicle_model: vehicle_model || 'Fortuner',
        vehicle_plate: vehicle_plate || 'NBC 1234',
        service_location,
        customer_phone: customer_phone || '',
        appointment_date,
        time_slot,
      },
      {
        id: createdBooking?.id,
        syncToRemote: false,
      }
    );

    const savedBooking = createdBooking || localSaved;
    upsertSharedJobFromBooking(savedBooking);

    return NextResponse.json({ success: true, booking: savedBooking }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid JSON payload';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// DELETE /api/bookings - Delete booking by id (?id=<UUID>)
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'Missing required query parameter: id (e.g. /api/bookings?id=<UUID>)' },
        { status: 400 }
      );
    }

    // Delete linked jobs and booking from Supabase
    if (!isMockMode) {
      try {
        await supabase.from('jobs').delete().eq('booking_id', id);
        const { error } = await supabase.from('bookings').delete().eq('id', id);
        if (error) {
          console.warn('Supabase delete warning:', error.message);
        }
      } catch (sbErr) {
        console.warn('Supabase delete error:', sbErr);
      }
    }

    // Also cancel from mockDb and clean shared server jobs store
    mockDb.cancelBooking(id);
    removeSharedJobByBookingId(id);

    return NextResponse.json(
      { success: true, message: `Booking ${id} successfully deleted.` },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
