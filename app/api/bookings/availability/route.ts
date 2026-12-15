import { NextRequest, NextResponse } from 'next/server';
import { supabase, isMockMode, mockDb } from '@/lib/supabase';
import { hasSharedJobConflict } from '@/lib/server-jobs-store';
import { AvailabilityResponse } from '@/lib/types';
import { availabilityQuerySchema } from '@/lib/validations/booking';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date');
  const timeSlot = searchParams.get('time_slot');

  if (!date || !timeSlot) {
    return NextResponse.json(
      { error: 'Missing required parameters: date and time_slot' },
      { status: 400 }
    );
  }

  try {
    // 1. Shared jobs conflict check
    if (hasSharedJobConflict(date, timeSlot)) {
      return NextResponse.json<AvailabilityResponse>(
        {
          available: false,
          code: 'FTC-01',
          message: 'Requested time slot conflicts with an existing booking.',
        },
        { status: 409 }
      );
    }

    if (isMockMode) {
      const available = mockDb.checkAvailability(date, timeSlot);
      if (!available) {
        return NextResponse.json<AvailabilityResponse>(
          {
            available: false,
            code: 'FTC-01',
            message: 'Requested time slot conflicts with an existing booking.',
          },
          { status: 409 }
        );
      }
      return NextResponse.json<AvailabilityResponse>({ available: true });
    }

    // Live Supabase DB Query
    const { data: existingBookings, error } = await supabase
      .from('bookings')
      .select('id')
      .eq('appointment_date', date)
      .eq('time_slot', timeSlot)
      .neq('status', 'CANCELLED');

    if (error) {
      // Fallback to mock check if Supabase is unreachable
      const available = mockDb.checkAvailability(date, timeSlot);
      if (!available) {
        return NextResponse.json<AvailabilityResponse>(
          {
            available: false,
            code: 'FTC-01',
            message: 'Requested time slot conflicts with an existing booking.',
          },
          { status: 409 }
        );
      }
      return NextResponse.json<AvailabilityResponse>({ available: true });
    }

    if (existingBookings && existingBookings.length > 0) {
      return NextResponse.json<AvailabilityResponse>(
        {
          available: false,
          code: 'FTC-01',
          message: 'Requested time slot conflicts with an existing booking.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json<AvailabilityResponse>({ available: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'Internal server error checking availability', details: String(err) },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = availabilityQuerySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Missing required body fields: date and time_slot',
          code: 'VALIDATION_ERROR',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { date, time_slot } = parsed.data;

    // 1. Shared jobs conflict check
    if (hasSharedJobConflict(date, time_slot)) {
      return NextResponse.json<AvailabilityResponse>(
        {
          available: false,
          code: 'FTC-01',
          message: 'Requested time slot conflicts with an existing booking.',
        },
        { status: 409 }
      );
    }

    // 2. Live Supabase conflict check
    if (!isMockMode) {
      try {
        const { data: existingBookings } = await supabase
          .from('bookings')
          .select('id')
          .eq('appointment_date', date)
          .eq('time_slot', time_slot)
          .neq('status', 'CANCELLED');

        if (existingBookings && existingBookings.length > 0) {
          return NextResponse.json<AvailabilityResponse>(
            {
              available: false,
              code: 'FTC-01',
              message: 'Requested time slot conflicts with an existing booking.',
            },
            { status: 409 }
          );
        }
      } catch (err) {
        console.warn('Supabase availability POST check failed, falling back to mockDb:', err);
      }
    }

    // 2. Memory / mockDb check fallback
    const available = mockDb.checkAvailability(date, time_slot);
    if (!available) {
      return NextResponse.json<AvailabilityResponse>(
        {
          available: false,
          code: 'FTC-01',
          message: 'Requested time slot conflicts with an existing booking.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json<AvailabilityResponse>({ available: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'Internal server error', details: String(err) },
      { status: 500 }
    );
  }
}
