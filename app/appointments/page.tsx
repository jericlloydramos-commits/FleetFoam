'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Header } from '@/components/ui/Header';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Booking, Job, AppNotification } from '@/lib/types';
import { mockDb, NOTIFICATIONS_CHANGE_EVENT } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { RoleGuard } from '@/components/auth/RoleGuard';
import {
  Calendar,
  Clock,
  MapPin,
  Car,
  AlertTriangle,
  XCircle,
  PlusCircle,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  PhoneCall,
  UserCheck,
  User,
  Sparkles,
  Star,
  RefreshCw,
  Lock,
  Trash2,
} from 'lucide-react';

export default function MyAppointmentsPage() {
  const { user, profile } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancellationSuccess, setCancellationSuccess] = useState(false);
  const [activeNotification, setActiveNotification] = useState<AppNotification | null>(null);
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingHover, setRatingHover] = useState<number | null>(null);
  const [ratingReview, setRatingReview] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'ACTIVE' | 'HISTORY'>('ALL');
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [hasPromptedApproval, setHasPromptedApproval] = useState(false);
  const [cancelLockedModalOpen, setCancelLockedModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    if (!user) {
      setBookings([]);
      setJobs([]);
      return;
    }

    try {
      // 1. Live sync customer's bookings & jobs from server API & Supabase
      await mockDb.syncJobsFromApi();
      await mockDb.syncBookingsFromSupabase(user.id, profile?.role);
    } catch {
      // Fallback to local cache
    }

    // 2. Load all jobs to dynamically resolve crew assignees and live statuses
    const allJobs = mockDb.getJobs();
    setJobs(allJobs);

    // 3. Filter bookings with deep job-synchronization & customer profile matching
    const userBookings = mockDb.getBookingsByCustomerId(user.id, profile?.role, user.email);
    setBookings(userBookings);

    // 4. Auto-prioritize booking awaiting customer approval (CUS-09 & Sir Kristian approval requirement)
    const awaitingJob = allJobs.find((j) => j.status === 'AWAITING_APPROVAL');
    const awaitingBooking = userBookings.find((b) => {
      const matchJob = allJobs.find((j) => j.booking_id === b.id || j.id === b.id);
      return b.status === 'AWAITING_APPROVAL' || matchJob?.status === 'AWAITING_APPROVAL';
    }) || (awaitingJob?.booking ? userBookings.find((b) => b.id === awaitingJob.booking_id || b.id === awaitingJob.booking?.id || b.vehicle_plate === awaitingJob.booking?.vehicle_plate) : undefined);

    if (awaitingBooking) {
      setSelectedBooking(awaitingBooking);
      if (!hasPromptedApproval) {
        setApprovalModalOpen(true);
        setHasPromptedApproval(true);
      }
    } else if (awaitingJob && awaitingJob.booking) {
      const tempBooking: Booking = {
        ...awaitingJob.booking,
        id: awaitingJob.booking_id || awaitingJob.booking.id,
        status: 'AWAITING_APPROVAL',
      };
      setSelectedBooking(tempBooking);
      if (!hasPromptedApproval) {
        setApprovalModalOpen(true);
        setHasPromptedApproval(true);
      }
    } else {
      setSelectedBooking((prev) => {
        if (prev && userBookings.some((b) => b.id === prev.id)) {
          return userBookings.find((b) => b.id === prev.id) || null;
        }
        return userBookings.length > 0 ? userBookings[0] : null;
      });
    }

    // 5. Look for recent unread notifications for this customer (prioritize SERVICE_AWAITING_APPROVAL)
    const notifs = mockDb.getNotifications(user.id, profile?.role, user.email);
    const latest = notifs.find(
      (n) =>
        (n.type === 'SERVICE_AWAITING_APPROVAL' ||
          n.type === 'CUSTOMER_ACCEPTED' ||
          n.type === 'CUSTOMER_APPROVED_RATED' ||
          n.type === 'FOLLOWUP_RESCHEDULED' ||
          n.type === 'JOB_COMPLETED_CUSTOMER') &&
        !n.read
    );
    if (latest) {
      setActiveNotification(latest);
      if (latest.type === 'SERVICE_AWAITING_APPROVAL' && !hasPromptedApproval) {
        setApprovalModalOpen(true);
        setHasPromptedApproval(true);
      }
    }
  }, [user, profile, hasPromptedApproval]);

  useEffect(() => {
    loadBookings();

    const handleUpdate = () => {
      loadBookings();
    };

    // 1. Same-window custom notification event
    window.addEventListener(NOTIFICATIONS_CHANGE_EVENT, handleUpdate);

    // 2. Cross-tab storage synchronization (fires when crew updates in another tab)
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === 'fleetfoam_mock_jobs_v4' ||
        e.key === 'fleetfoam_mock_bookings_v4' ||
        e.key === 'fleetfoam_notifications_v2'
      ) {
        loadBookings();
      }
    };
    window.addEventListener('storage', handleStorage);

    // 3. Instant cross-tab BroadcastChannel
    let broadcastChannel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        broadcastChannel = new BroadcastChannel('fleetfoam_state_channel');
        broadcastChannel.onmessage = () => {
          loadBookings();
        };
      } catch {}
    }

    // 4. Polling fallback every 3 seconds for active dispatches
    const pollInterval = setInterval(() => {
      loadBookings();
    }, 3000);

    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGE_EVENT, handleUpdate);
      window.removeEventListener('storage', handleStorage);
      if (broadcastChannel) broadcastChannel.close();
      clearInterval(pollInterval);
    };
  }, [loadBookings]);

  const handleCancelBooking = async (bookingId: string) => {
    // Evaluation Rule (Sir Kristian): "Once approved, dapat dili na ma cancel"
    const booking = bookings.find((b) => b.id === bookingId);
    if (booking?.is_approved) {
      setCancelModalOpen(false);
      setCancelLockedModalOpen(true);
      return;
    }

    const success = mockDb.cancelBooking(bookingId);
    if (!success) {
      setCancelModalOpen(false);
      setCancelLockedModalOpen(true);
      return;
    }

    await loadBookings();
    setCancelModalOpen(false);
    setCancellationSuccess(true);
    setTimeout(() => setCancellationSuccess(false), 4000);
  };

  const handleDeleteBooking = (bookingId: string) => {
    setDeleteTargetId(bookingId);
  };

  // Customer clicks "Approve Work" -> marks service as completed and triggers rating feature right after
  const handleApprove = async (explicitTargetId?: string | React.MouseEvent) => {
    const awaitingJob = jobs.find((j) => j.status === 'AWAITING_APPROVAL') ||
                        mockDb.getJobs().find((j) => j.status === 'AWAITING_APPROVAL');

    let targetId = typeof explicitTargetId === 'string' ? explicitTargetId : undefined;
    if (!targetId) {
      if (selectedBooking && (selectedBooking.status === 'AWAITING_APPROVAL' || awaitingJob?.booking_id === selectedBooking.id)) {
        const matchingJob = jobs.find((j) => j.booking_id === selectedBooking.id) ||
                            mockDb.getJobs().find((j) => j.booking_id === selectedBooking.id);
        targetId = matchingJob ? matchingJob.id : selectedBooking.id;
      } else if (awaitingJob) {
        targetId = awaitingJob.id;
      } else if (selectedBooking) {
        const matchingJob = jobs.find((j) => j.booking_id === selectedBooking.id) ||
                            mockDb.getJobs().find((j) => j.booking_id === selectedBooking.id);
        targetId = matchingJob ? matchingJob.id : selectedBooking.id;
      }
    }

    if (!targetId) return;

    setIsSubmitting(true);
    try {
      const res = mockDb.approveJob(targetId);
      if (res.success) {
        setApprovalModalOpen(false);
        setActiveNotification(null);

        // Mark any SERVICE_AWAITING_APPROVAL notification as read
        mockDb.getNotifications().forEach((n) => {
          if (n.type === 'SERVICE_AWAITING_APPROVAL') {
            mockDb.markNotificationAsRead(n.id);
          }
        });

        await loadBookings();
        // Immediately pop up the rating feature right after approving
        setRatingValue(5);
        setRatingReview('');
        setRateModalOpen(true);
        setActionToast(
          '🎉 Appointment approved & marked completed! Please take a moment to rate your specialist below.'
        );
        setTimeout(() => setActionToast(null), 7000);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Customer submits rating right after approval or from history
  const handleRateSubmit = async () => {
    const awaitingJob = jobs.find((j) => j.status === 'AWAITING_APPROVAL') ||
                        mockDb.getJobs().find((j) => j.status === 'AWAITING_APPROVAL');
    let targetId: string | undefined;
    if (selectedBooking) {
      const matchingJob = jobs.find((j) => j.booking_id === selectedBooking.id) ||
                          mockDb.getJobs().find((j) => j.booking_id === selectedBooking.id);
      targetId = matchingJob ? matchingJob.id : selectedBooking.id;
    } else if (awaitingJob) {
      targetId = awaitingJob.id;
    }
    if (!targetId) return;

    setIsSubmitting(true);
    try {
      const res = mockDb.rateCompletedJob(
        targetId,
        ratingValue,
        ratingReview.trim() || undefined
      );
      if (res.success) {
        setRateModalOpen(false);
        setRatingReview('');
        setActionToast(
          `Thank you for your rating! Specialist work rated ${ratingValue}★ stars.`
        );
        setTimeout(() => setActionToast(null), 6000);
        await loadBookings();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApproveAndRate = async (explicitTargetId?: string | React.MouseEvent) => {
    const awaitingJob = jobs.find((j) => j.status === 'AWAITING_APPROVAL') ||
                        mockDb.getJobs().find((j) => j.status === 'AWAITING_APPROVAL');
    let targetId = typeof explicitTargetId === 'string' ? explicitTargetId : undefined;
    if (!targetId) {
      if (selectedBooking && (selectedBooking.status === 'AWAITING_APPROVAL' || awaitingJob?.booking_id === selectedBooking.id)) {
        const matchingJob = jobs.find((j) => j.booking_id === selectedBooking.id) ||
                            mockDb.getJobs().find((j) => j.booking_id === selectedBooking.id);
        targetId = matchingJob ? matchingJob.id : selectedBooking.id;
      } else if (awaitingJob) {
        targetId = awaitingJob.id;
      } else if (selectedBooking) {
        const matchingJob = jobs.find((j) => j.booking_id === selectedBooking.id) ||
                            mockDb.getJobs().find((j) => j.booking_id === selectedBooking.id);
        targetId = matchingJob ? matchingJob.id : selectedBooking.id;
      }
    }
    if (!targetId) return;

    setIsSubmitting(true);
    try {
      const res = mockDb.approveAndRateJob(targetId, ratingValue, ratingReview.trim() || undefined);
      if (res.success) {
        setApprovalModalOpen(false);
        setActiveNotification(null);
        setRateModalOpen(false);
        setRatingReview('');
        setActionToast(
          `Thank you! You approved this detailing appointment with a ${ratingValue}★ rating. Your service is marked completed.`
        );
        setTimeout(() => setActionToast(null), 6000);
        await loadBookings();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendFeedback = async () => {
    if (!feedbackText.trim()) return;
    const awaitingJob = jobs.find((j) => j.status === 'AWAITING_APPROVAL') ||
                        mockDb.getJobs().find((j) => j.status === 'AWAITING_APPROVAL');
    let targetId: string | undefined;
    if (selectedBooking) {
      const matchingJob = jobs.find((j) => j.booking_id === selectedBooking.id) ||
                          mockDb.getJobs().find((j) => j.booking_id === selectedBooking.id);
      targetId = matchingJob ? matchingJob.id : selectedBooking.id;
    } else if (awaitingJob) {
      targetId = awaitingJob.id;
    }
    if (!targetId) return;

    setIsSubmitting(true);
    try {
      const res = mockDb.rejectJobWithFeedback(targetId, feedbackText.trim());
      if (res.success) {
        setApprovalModalOpen(false);
        setActiveNotification(null);
        setFeedbackModalOpen(false);
        setFeedbackText('');
        setActionToast(
          'Your feedback has been sent to Operations. Admin will schedule another day for your specialist to return.'
        );
        setTimeout(() => setActionToast(null), 6000);
        await loadBookings();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'OPERATIONS']}>
      <div className="min-h-screen bg-slate-subtle text-slate-900 flex flex-col font-sans">
        <Header />

        <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        {/* Navigation Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-sky-700 uppercase tracking-wider mb-1">
              <span>Customer Portal</span>
              <span>&bull;</span>
              <span>CUS-09 &bull; CUS-10</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight text-slate-900">
              My Detail Appointments
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Review your scheduled mobile fleet detailing appointments and dispatch status.
            </p>
          </div>

          <Link
            href="/booking"
            className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs rounded-xl shadow-md flex items-center gap-2 transition-all min-h-[44px]"
          >
            <PlusCircle size={16} /> Book New Service
          </Link>
        </div>

        {/* Toast confirmation banner */}
        {actionToast && (
          <div
            role="status"
            className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 shadow-md flex items-center justify-between gap-4 animate-fadeIn"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 size={18} />
              </div>
              <p className="text-xs font-bold">{actionToast}</p>
            </div>
            <button
              type="button"
              onClick={() => setActionToast(null)}
              className="text-emerald-700 hover:text-emerald-950 font-black text-xs p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Cancellation Success Feedback Toast */}
        {cancellationSuccess && (
          <div
            role="status"
            className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 shadow-sm flex items-center gap-3 animate-fadeIn"
          >
            <CheckCircle2 size={20} className="text-amber-600 flex-shrink-0" />
            <div className="text-xs font-bold">
              Appointment successfully cancelled. Status has been broadcasted to Fleet Crew and Operations.
            </div>
          </div>
        )}

        {/* Real-Time Notification Alert Banner */}
        {activeNotification && (
          <div
            role="status"
            className={`p-4 rounded-2xl border-2 shadow-md flex items-center justify-between gap-4 animate-fadeIn ${
              activeNotification.type === 'SERVICE_AWAITING_APPROVAL'
                ? 'bg-purple-50 border-purple-400 text-purple-950'
                : activeNotification.type === 'JOB_COMPLETED_CUSTOMER'
                ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                : 'bg-sky-50 border-sky-400 text-sky-950'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  activeNotification.type === 'SERVICE_AWAITING_APPROVAL'
                    ? 'bg-purple-600 text-white'
                    : activeNotification.type === 'JOB_COMPLETED_CUSTOMER'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-sky-600 text-white'
                }`}
              >
                {activeNotification.type === 'SERVICE_AWAITING_APPROVAL' ? (
                  <Sparkles size={22} className="animate-pulse text-amber-300" />
                ) : activeNotification.type === 'JOB_COMPLETED_CUSTOMER' ? (
                  <Sparkles size={22} className="animate-pulse" />
                ) : (
                  <UserCheck size={22} />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                      activeNotification.type === 'SERVICE_AWAITING_APPROVAL'
                        ? 'bg-purple-200 text-purple-900'
                        : activeNotification.type === 'JOB_COMPLETED_CUSTOMER'
                        ? 'bg-emerald-200 text-emerald-900'
                        : 'bg-sky-200 text-sky-900'
                    }`}
                  >
                    {activeNotification.title}
                  </span>
                </div>
                <p className="text-xs font-bold mt-1">
                  {activeNotification.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {activeNotification.type === 'SERVICE_AWAITING_APPROVAL' && (
                <button
                  type="button"
                  onClick={() => setApprovalModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-black text-xs uppercase tracking-wider shadow-sm flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles size={13} className="text-amber-300" /> Review & Approve
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  mockDb.markNotificationAsRead(activeNotification.id);
                  setActiveNotification(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                title="Dismiss"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Persistent Detailing Finished • Inspection & Approval Required Alert Banner */}
        {(() => {
          const awaitingJob = jobs.find((j) => j.status === 'AWAITING_APPROVAL') ||
                              mockDb.getJobs().find((j) => j.status === 'AWAITING_APPROVAL');
          const isAwaiting = selectedBooking?.status === 'AWAITING_APPROVAL' || awaitingJob !== undefined;
          if (!isAwaiting) return null;

          const specialistName = awaitingJob?.assignee?.name || jobs.find((j) => j.booking_id === selectedBooking?.id)?.assignee?.name || 'Detail Specialist';
          const vehicleMake = awaitingJob?.booking?.vehicle_make || selectedBooking?.vehicle_make || 'Vehicle';
          const vehiclePlate = awaitingJob?.booking?.vehicle_plate || selectedBooking?.vehicle_plate || 'N/A';

          return (
            <div
              role="alert"
              className="p-4 sm:p-5 rounded-2xl border-2 border-purple-500 bg-gradient-to-r from-purple-50 via-indigo-50 to-emerald-50 text-slate-900 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-fadeIn"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-md">
                  <Sparkles size={24} className="text-amber-300 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-600 text-white shadow-xs">
                      Inspection & Approval Required
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-purple-200">
                      {vehicleMake} [{vehiclePlate}]
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-slate-800 mt-1">
                    Detail Specialist <strong className="text-purple-700 underline font-black">{specialistName}</strong> has finished detailing your vehicle on-site. Please inspect and approve your service!
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 w-full md:w-auto shrink-0 flex-wrap">
                <button
                  type="button"
                  id="btn-open-approval-modal"
                  onClick={() => setApprovalModalOpen(true)}
                  className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5 cursor-pointer transition-all hover:scale-105"
                >
                  <Sparkles size={15} className="text-amber-300" />
                  <span>Inspect & Approve</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleApprove(awaitingJob?.id || selectedBooking?.id)}
                  className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5 cursor-pointer transition-all hover:scale-105 disabled:opacity-50"
                >
                  <CheckCircle2 size={16} />
                  <span>Approve Work</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setFeedbackText('');
                    setFeedbackModalOpen(true);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 font-bold text-xs uppercase tracking-wider shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <AlertTriangle size={15} className="text-rose-600" />
                  <span>Report Issue</span>
                </button>
              </div>
            </div>
          );
        })()}

        {bookings.length === 0 ? (
          /* Empty State (CUS Empty State) */
          <div className="stitch-card p-12 text-center space-y-4">
            <div className="w-16 h-16 bg-sky-50 text-sky-600 rounded-2xl flex items-center justify-center mx-auto border border-sky-100">
              <Calendar size={32} />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">No Appointments Scheduled</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              You do not have any active detailing appointments. Book an on-demand wash for your fleet today.
            </p>
            <Link
              href="/booking"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-sky-600 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-sky-700"
            >
              <PlusCircle size={14} /> Schedule First Detail
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Appointments List (CUS-09) */}
            <div className="space-y-3 lg:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-400 tracking-wider block">
                  Your Bookings
                </span>
                <span className="text-[11px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                  Total: {bookings.length}
                </span>
              </div>

              {/* View Filter Tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setHistoryFilter('ALL')}
                  className={`flex-1 py-1 px-2 rounded-lg font-bold transition-all cursor-pointer ${
                    historyFilter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  All ({bookings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter('ACTIVE')}
                  className={`flex-1 py-1 px-2 rounded-lg font-bold transition-all cursor-pointer ${
                    historyFilter === 'ACTIVE' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Active ({bookings.filter(b => b.status !== 'COMPLETED' && b.status !== 'CANCELLED').length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter('HISTORY')}
                  className={`flex-1 py-1 px-2 rounded-lg font-bold transition-all cursor-pointer ${
                    historyFilter === 'HISTORY' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  History ({bookings.filter(b => b.status === 'COMPLETED' || b.status === 'CANCELLED').length})
                </button>
              </div>

              {(() => {
                const displayBookings = bookings.filter((b) => {
                  if (historyFilter === 'ACTIVE') return b.status !== 'COMPLETED' && b.status !== 'CANCELLED';
                  if (historyFilter === 'HISTORY') return b.status === 'COMPLETED' || b.status === 'CANCELLED';
                  return true;
                });

                if (displayBookings.length === 0) {
                  return (
                    <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
                      No {historyFilter === 'HISTORY' ? 'past completed/cancelled' : 'active'} appointments found.
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    {displayBookings.map((booking) => {
                      const isSelected = selectedBooking?.id === booking.id;
                      const matchingJob = jobs.find((j) => j.booking_id === booking.id);
                      const isJobAwaiting = matchingJob?.status === 'AWAITING_APPROVAL';
                      const hasPendingNotif = Boolean(
                        activeNotification &&
                        activeNotification.type === 'SERVICE_AWAITING_APPROVAL' &&
                        (activeNotification.booking_id === booking.id || activeNotification.job_id === matchingJob?.id)
                      );
                      const cardStatus = (booking.status === 'IN_PROGRESS' && (isJobAwaiting || hasPendingNotif))
                        ? 'AWAITING_APPROVAL'
                        : (matchingJob?.status === 'NEEDS_REVISIT' ? 'NEEDS_REVISIT' : booking.status);

                      return (
                        <button
                          key={booking.id}
                          type="button"
                          onClick={() => setSelectedBooking(booking)}
                          className={`w-full text-left p-4 rounded-2xl border transition-all ${
                            isSelected
                              ? 'bg-sky-50/80 border-sky-400 shadow-sm ring-2 ring-sky-200'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex justify-between items-start mb-2">
                            <span className="text-xs font-mono font-bold text-slate-400">
                              #{booking.id.slice(-6)}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <StatusBadge status={cardStatus} size="sm" />
                              {(booking.status === 'COMPLETED' || booking.status === 'CANCELLED') && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteBooking(booking.id);
                                  }}
                                  className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                                  title="Delete appointment record from history"
                                  aria-label="Delete appointment from history"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>

                      <h4 className="text-sm font-extrabold text-slate-900">
                        {booking.vehicle_make} {booking.vehicle_model}
                      </h4>
                      <p className="text-xs font-medium text-slate-600 mt-0.5 truncate">
                        {booking.service?.name}
                      </p>

                      {/* Dynamic Crew Assignment status */}
                      <div className="mt-2 text-[11px] font-semibold flex items-center gap-1.5">
                        {matchingJob?.assignee ? (
                          <span className="text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200 font-bold truncate">
                            Specialist: {matchingJob.assignee.name}
                          </span>
                        ) : booking.status === 'CANCELLED' ? (
                          <span className="text-slate-400 font-medium">Cancelled</span>
                        ) : (
                          <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-bold truncate">
                            ⏳ Awaiting Crew Assignment
                          </span>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-500">
                        <span className="flex items-center gap-1">
                          <Calendar size={12} className="text-sky-600" /> {booking.appointment_date}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock size={12} className="text-sky-600" /> {booking.time_slot.split(' - ')[0]}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>

            {/* Appointment Details View (CUS-10) */}
            {selectedBooking && (() => {
              const selectedJob = jobs.find((j) => j.booking_id === selectedBooking.id);
              const isJobAwaiting = selectedJob?.status === 'AWAITING_APPROVAL';
              const hasPendingNotif = Boolean(
                activeNotification &&
                activeNotification.type === 'SERVICE_AWAITING_APPROVAL' &&
                (activeNotification.booking_id === selectedBooking.id || activeNotification.job_id === selectedJob?.id)
              );
              const effectiveDetailsStatus = (selectedBooking.status === 'IN_PROGRESS' && (isJobAwaiting || hasPendingNotif))
                ? 'AWAITING_APPROVAL'
                : (selectedJob?.status === 'NEEDS_REVISIT' ? 'NEEDS_REVISIT' : selectedBooking.status);

              const isCompleted = effectiveDetailsStatus === 'COMPLETED';
              const isCancelled = effectiveDetailsStatus === 'CANCELLED';
              const isAwaitingApproval = effectiveDetailsStatus === 'AWAITING_APPROVAL';
              const isNeedsRevisit = effectiveDetailsStatus === 'NEEDS_REVISIT';
              const hasAssignee = Boolean(selectedJob?.assignee);
              // "Once approved, dili na ma cancel" - Sir Kristian
              const isApprovedByOps = Boolean(selectedBooking.is_approved || selectedJob?.is_approved || hasAssignee);

              return (
                <div className="lg:col-span-2 space-y-6">
                  <div className="stitch-card p-6 sm:p-8 space-y-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-slate-200">
                      <div>
                        <span className="text-xs font-bold uppercase text-sky-700 tracking-wider">
                          Appointment Details &bull; #{selectedBooking.id}
                        </span>
                        <h2 className="text-2xl font-black text-slate-900 mt-1">
                          {selectedBooking.vehicle_make} {selectedBooking.vehicle_model}
                        </h2>
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">
                          Plate Number: <span className="font-mono font-bold text-slate-800">{selectedBooking.vehicle_plate}</span>
                        </p>
                      </div>

                      <StatusBadge status={effectiveDetailsStatus} size="lg" />
                    </div>

                  {/* Summary Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                        <Car size={14} className="text-sky-600" /> Selected Detailing Package
                      </span>
                      <p className="text-sm font-extrabold text-slate-900">
                        {selectedBooking.service?.name}
                      </p>
                      <p className="text-xs text-slate-600 font-medium">
                        {selectedBooking.service?.description}
                      </p>
                      <div className="pt-2 flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-500">Duration: {selectedBooking.service?.duration_min} mins</span>
                        <span className="text-sky-800 font-extrabold text-sm">
                          ₱{selectedBooking.service?.price.toLocaleString('en-PH', { minimumFractionDigits: 2 })} PHP
                        </span>
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                        <MapPin size={14} className="text-sky-600" /> Service Location
                      </span>
                      <p className="text-sm font-extrabold text-slate-900">
                        {selectedBooking.service_location}
                      </p>
                      <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1 pt-2">
                        <Clock size={14} className="text-sky-600" /> Reserved Window
                      </span>
                      <p className="text-xs font-bold text-slate-800">
                        {selectedBooking.appointment_date} &bull; {selectedBooking.time_slot}
                      </p>
                    </div>
                  </div>

                  {/* Operational Crew & Service Assignment Status */}
                  <div className="space-y-4">
                        {/* ─── CUSTOMER INSPECTION & APPROVAL CARD ───────────── */}
                        {isAwaitingApproval && (
                          <div className="p-6 rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50 to-sky-50 border-2 border-emerald-400 shadow-lg space-y-4 animate-fadeIn">
                            <div className="flex items-start gap-3.5">
                              <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
                                <Sparkles size={22} className="text-amber-300" />
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md ${
                                    isAwaitingApproval 
                                      ? 'bg-purple-700 text-white shadow-xs animate-pulse' 
                                      : selectedBooking.status === 'IN_PROGRESS'
                                      ? 'bg-sky-700 text-white shadow-xs'
                                      : 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                                  }`}>
                                    {isAwaitingApproval 
                                      ? 'Detailing Finished • Customer Sign-off Required' 
                                      : selectedBooking.status === 'IN_PROGRESS'
                                      ? 'Detailing Underway • Customer Final Decision'
                                      : selectedBooking.status === 'ARRIVED'
                                      ? 'Specialist On Site • Customer Sign-off'
                                      : 'Customer Verification & Sign-off'}
                                  </span>
                                  <span className="text-xs font-mono font-bold text-slate-500">
                                    Plate: {selectedBooking.vehicle_plate}
                                  </span>
                                </div>
                                <h3 className="text-base font-black text-slate-900 mt-1.5">
                                  {isAwaitingApproval
                                    ? 'Your Specialist Finished Detailing Your Vehicle!'
                                    : selectedBooking.status === 'IN_PROGRESS'
                                    ? 'Vehicle Detailing Underway — Customer Approval Required'
                                    : 'Customer Quality Verification & Approval'}
                                </h3>
                                <p className="text-xs text-slate-600 leading-relaxed mt-1">
                                  As the customer, you have the final say on whether the job is finished. Specialist <strong className="text-slate-900">{selectedJob?.assignee?.name || 'Assigned Specialist'}</strong> cannot officially complete this service without your approval. If you are satisfied with the detailing work, click <strong className="text-emerald-700">Approve Work</strong> to officially mark it completed and leave a rating. If any spots were missed or you are unsatisfied, click <strong className="text-rose-700">Report Issue</strong> so our Admin can schedule a return visit.
                                </p>
                              </div>
                            </div>

                            {/* Customer Decision Action Buttons: Approve Work & Report Issue */}
                            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                              {/* Approve Work Button */}
                              <button
                                id="btn-approve-work"
                                type="button"
                                disabled={isSubmitting}
                                onClick={handleApprove}
                                className="w-full sm:flex-1 min-h-[52px] py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md flex items-center justify-center gap-2.5 transition-all cursor-pointer ring-2 ring-emerald-400/40 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
                                title="Click to approve and officially mark service as completed"
                              >
                                <CheckCircle2 size={19} className="shrink-0 text-emerald-100" />
                                <span className="text-sm font-black">Approve Work</span>
                                <span className="text-[11px] font-bold opacity-90 hidden sm:inline">
                                  &bull; Mark as Completed
                                </span>
                              </button>

                              {/* Report Issue Button */}
                              <button
                                id="btn-report-issue"
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => {
                                  setFeedbackText('');
                                  setFeedbackModalOpen(true);
                                }}
                                className="w-full sm:flex-1 min-h-[52px] py-3.5 px-5 bg-white hover:bg-rose-50 text-rose-700 border-2 border-rose-300 hover:border-rose-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
                                title="Report issue to admin so the crew can return and fix the work"
                              >
                                <AlertTriangle size={19} className="text-rose-600 shrink-0" />
                                <span className="text-sm font-black">Report Issue</span>
                                <span className="text-[11px] font-bold opacity-80 hidden sm:inline">
                                  &bull; Send to Admin
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* ─── LIVE SERVICE PROGRESS TRACKER (BEFORE AWAITING APPROVAL) ─── */}
                        {!isCompleted && !isCancelled && !isAwaitingApproval && !isNeedsRevisit && (
                          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="relative flex h-2.5 w-2.5">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500"></span>
                                </span>
                                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                                  Live Appointment Status: {effectiveDetailsStatus.replace(/_/g, ' ')}
                                </h4>
                              </div>
                              <span className="text-[11px] font-bold text-slate-500 bg-slate-200/80 px-2.5 py-0.5 rounded-full">
                                {hasAssignee ? `Specialist: ${selectedJob?.assignee?.name}` : 'Awaiting Specialist Assignment'}
                              </span>
                            </div>

                            <p className="text-xs text-slate-600 leading-relaxed">
                              {selectedBooking.status === 'SCHEDULED' && !hasAssignee && (
                                <>
                                  Your appointment has been placed! Our Operations dispatch is currently coordinating with available specialists. You will be notified once a specialist is assigned.
                                </>
                              )}
                              {selectedBooking.status === 'SCHEDULED' && hasAssignee && (
                                <>
                                  Specialist <strong className="text-slate-900">{selectedJob?.assignee?.name}</strong> has been assigned to your appointment. Service is scheduled for {selectedBooking.appointment_date} ({selectedBooking.time_slot}).
                                </>
                              )}
                              {selectedBooking.status === 'ON_THE_WAY' && (
                                <>
                                  Specialist <strong className="text-slate-900">{selectedJob?.assignee?.name}</strong> is currently on the way to your location with the mobile detailing van.
                                </>
                              )}
                              {selectedBooking.status === 'ARRIVED' && (
                                <>
                                  Specialist <strong className="text-slate-900">{selectedJob?.assignee?.name}</strong> has arrived on-site and is setting up the equipment.
                                </>
                              )}
                              {selectedBooking.status === 'IN_PROGRESS' && (
                                <>
                                  Detailing is actively underway on your {selectedBooking.vehicle_make} {selectedBooking.vehicle_model}. Your specialist will submit the finished job for your inspection and sign-off shortly.
                                </>
                              )}
                            </p>

                            <div className="pt-2 border-t border-slate-200/80 flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                              <Lock size={12} className="text-slate-400" />
                              <span>Customer completion button unlocks once your specialist marks the job as <strong>Awaiting Approval</strong>.</span>
                            </div>
                          </div>
                        )}

                        {/* ─── DISSATISFACTION / REVISIT ALERT ───────────────── */}
                        {isNeedsRevisit && (
                          <div className="p-5 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-950 shadow-sm space-y-2 animate-fadeIn">
                            <div className="flex items-center gap-2">
                              <RefreshCw size={18} className="text-rose-600 animate-spin" />
                              <h4 className="text-xs font-black uppercase tracking-wider text-rose-900">
                                Touch-up Visit Pending With Operations
                              </h4>
                            </div>
                            <p className="text-xs text-rose-900 leading-relaxed">
                              Your feedback was received: <strong className="italic">&quot;{selectedBooking.customer_feedback}&quot;</strong>.
                              Operations Dispatch is scheduling another day for specialist <strong>{selectedJob?.assignee?.name || 'Assigned Specialist'}</strong> to return and finish your vehicle.
                            </p>
                          </div>
                        )}

                        {/* ─── COMPLETED RATING & REVIEW CARD ────────────────── */}
                        {isCompleted && (
                          <div className="p-5 rounded-2xl bg-emerald-50/90 border border-emerald-300 text-emerald-950 shadow-sm space-y-3 animate-fadeIn">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 size={20} className="text-emerald-600" />
                                <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950">
                                  Service Completed &amp; Customer Approved
                                </h4>
                              </div>
                              {selectedBooking.rating ? (
                                <div className="flex items-center gap-1">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                      key={s}
                                      size={16}
                                      className={
                                        s <= (selectedBooking.rating || 0)
                                          ? 'fill-amber-400 text-amber-400'
                                          : 'text-slate-300'
                                      }
                                    />
                                  ))}
                                  <span className="text-xs font-black text-slate-800 ml-1">
                                    {selectedBooking.rating}/5 Stars
                                  </span>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRatingValue(5);
                                    setRatingReview('');
                                    setRateModalOpen(true);
                                  }}
                                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer ring-2 ring-amber-300 hover:scale-[1.02] active:scale-[0.98]"
                                >
                                  <Star size={16} className="fill-slate-950" /> Rate Specialist&apos;s Work Now
                                </button>
                              )}
                            </div>
                            {selectedBooking.review && (
                              <p className="text-xs text-emerald-900 italic bg-white/70 p-3 rounded-xl border border-emerald-200">
                                &quot;{selectedBooking.review}&quot;
                              </p>
                            )}
                          </div>
                        )}

                        {/* Status Information Box */}
                        <div
                          className={`p-5 rounded-2xl border flex items-start gap-3.5 transition-all ${
                            isCompleted
                              ? 'bg-slate-50 border-slate-200 text-slate-700'
                              : isCancelled
                              ? 'bg-slate-50 border-slate-200 text-slate-700'
                              : hasAssignee
                              ? 'bg-sky-50/80 border-sky-300 text-sky-950 shadow-sm'
                              : 'bg-amber-50/80 border-amber-300 text-amber-950 shadow-sm'
                          }`}
                        >
                          {isCompleted ? (
                            <CheckCircle2 size={24} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                          ) : isCancelled ? (
                            <XCircle size={24} className="text-slate-400 flex-shrink-0 mt-0.5" />
                          ) : hasAssignee ? (
                            <ShieldCheck size={24} className="text-sky-700 flex-shrink-0 mt-0.5" />
                          ) : (
                            <Clock size={24} className="text-amber-600 flex-shrink-0 mt-0.5" />
                          )}
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-black uppercase tracking-wider">
                                {isCompleted
                                  ? 'Detailing Verified'
                                  : isCancelled
                                  ? 'Appointment Cancelled'
                                  : isAwaitingApproval
                                  ? 'Work Completed • Awaiting Sign-off'
                                  : isNeedsRevisit
                                  ? 'Touch-up Revisit Scheduled'
                                  : hasAssignee
                                  ? 'Appointment Accepted & Crew Assigned'
                                  : 'Pending Crew Assignment'}
                              </h4>
                              {hasAssignee && !isCompleted && !isCancelled && (
                                <span className="text-[10px] font-black uppercase tracking-wider bg-sky-200/90 text-sky-900 px-2 py-0.5 rounded">
                                  Confirmed
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-medium leading-relaxed">
                              {isCompleted ? (
                                <>
                                  Vehicle service finalized. Detailed by specialist{' '}
                                  <strong className="font-extrabold">{selectedJob?.assignee?.name || 'Mobile Field Crew'}</strong>. Thank you for choosing FleetFoam!
                                </>
                              ) : isCancelled ? (
                                <>
                                  This appointment was cancelled. Your slot has been released back to dispatch.
                                </>
                              ) : isAwaitingApproval ? (
                                <>
                                  Your vehicle was detailed on-site by{' '}
                                  <strong className="font-extrabold">{selectedJob?.assignee?.name}</strong>. Please check your car and approve the work above.
                                </>
                              ) : isNeedsRevisit ? (
                                <>
                                  Follow-up required. Operations is assigning another slot for{' '}
                                  <strong className="font-extrabold">{selectedJob?.assignee?.name}</strong> to return.
                                </>
                              ) : hasAssignee ? (
                                <>
                                  Your appointment was accepted by Detail Specialist{' '}
                                  <strong className="font-extrabold">{selectedJob?.assignee?.name}</strong>. They will arrive at your service location during your reserved window with the FleetFoam mobile unit.
                                </>
                              ) : (
                                <>
                                  Booking confirmed! Operations dispatch is currently assigning your detail specialist. You will receive an instant notification once assigned.
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                  {/* Actions (Cancel vs Call vs Decision) */}
                  <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-6 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setSupportModalOpen(true)}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-2 min-h-[44px] cursor-pointer transition-all"
                    >
                      <PhoneCall size={14} className="text-sky-600" /> Contact Support
                    </button>

                    {/* Prominent Customer Decision Buttons in the action bar - DYNAMICALLY RENDERED WHEN AWAITING APPROVAL */}
                    {isAwaitingApproval && (
                      <div className="flex items-center gap-2 w-full sm:w-auto animate-fadeIn">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => {
                            setFeedbackText('');
                            setFeedbackModalOpen(true);
                          }}
                          className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border-2 border-rose-300 hover:border-rose-400 text-xs font-black uppercase tracking-wide flex items-center justify-center gap-1.5 transition-all cursor-pointer min-h-[44px]"
                          title="Report issue to admin"
                        >
                          <AlertTriangle size={15} className="text-rose-600" /> Report Issue
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={handleApprove}
                          className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wide flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer min-h-[44px]"
                          title="Approve work and rate specialist"
                        >
                          <CheckCircle2 size={16} /> Approve Work
                        </button>
                      </div>
                    )}

                    {!isAwaitingApproval && !isCancelled && !isCompleted && (
                      isApprovedByOps ? (
                        <button
                          type="button"
                          onClick={() => setCancelLockedModalOpen(true)}
                          className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs hover:scale-[1.01] active:scale-[0.99] min-h-[44px]"
                          title="Approved by Operations: Once approved, appointments cannot be cancelled per policy. Click to view policy."
                        >
                          <Lock size={14} className="text-amber-600 shrink-0 animate-pulse" />
                          <span>Approved by Operations &bull; Cancellation Locked</span>
                          <span className="text-[10px] bg-amber-200/90 text-amber-900 font-black px-2 py-0.5 rounded-md">
                            Policy Info
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedBooking.is_approved) {
                              setCancelLockedModalOpen(true);
                            } else {
                              setCancelModalOpen(true);
                            }
                          }}
                          className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-xs font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] cursor-pointer"
                        >
                          <XCircle size={16} /> Cancel Appointment
                        </button>
                      )
                    )}

                    {(isCompleted || isCancelled) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBooking(selectedBooking.id)}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 hover:text-rose-900 border border-rose-300 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] cursor-pointer shadow-2xs hover:scale-[1.01] active:scale-[0.99]"
                        title="Permanently remove this past appointment record from your view"
                      >
                        <Trash2 size={16} className="text-rose-600" /> Delete Record from History
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
          </div>
        )}

        {/* ─── MODAL 1: Customer Rating Modal (Right After Approval or On-Demand) ─── */}
        {rateModalOpen && selectedBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="stitch-card max-w-md w-full p-6 sm:p-7 space-y-5 shadow-2xl animate-scaleIn bg-white rounded-3xl border border-slate-200">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-500 flex items-center justify-center mx-auto shadow-sm">
                <Star size={28} className="fill-amber-400 text-amber-400" />
              </div>

              <div className="text-center space-y-1">
                <span className="text-[11px] font-black uppercase tracking-widest text-sky-700">
                  Customer Sign-off &bull; Specialist Rating
                </span>
                <h3 className="text-xl font-black text-slate-900">
                  Rate Specialist&apos;s Work
                </h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Service has been approved and marked completed! How would you rate the specialist&apos;s work on your {selectedBooking.vehicle_make} {selectedBooking.vehicle_model}?
                </p>
              </div>

              {/* Interactive Star Picker */}
              <div className="py-3 bg-slate-50 rounded-2xl border border-slate-200 text-center space-y-2">
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const activeRating = ratingHover || ratingValue;
                    const isFilled = star <= activeRating;
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setRatingHover(star)}
                        onMouseLeave={() => setRatingHover(null)}
                        onClick={() => setRatingValue(star)}
                        className="p-1 hover:scale-110 transition-transform cursor-pointer focus:outline-none"
                        title={`Rate ${star} star${star > 1 ? 's' : ''}`}
                      >
                        <Star
                          size={32}
                          className={
                            isFilled
                              ? 'fill-amber-400 text-amber-400 drop-shadow-sm'
                              : 'text-slate-300'
                          }
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs font-black text-slate-700">
                  {ratingValue === 5 && '⭐⭐⭐⭐⭐ 5 Stars — Exceptional / Mirror Gloss!'}
                  {ratingValue === 4 && '⭐⭐⭐⭐ 4 Stars — Very Good Quality'}
                  {ratingValue === 3 && '⭐⭐⭐ 3 Stars — Good Standard Wash'}
                  {ratingValue === 2 && '⭐⭐ 2 Stars — Fair'}
                  {ratingValue === 1 && '⭐ 1 Star — Needs Improvement'}
                </div>
              </div>

              {/* Review Text Area */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 block">
                  Write a Review or Commendation (Optional)
                </label>
                <textarea
                  value={ratingReview}
                  onChange={(e) => setRatingReview(e.target.value)}
                  placeholder="e.g., Car is shining like brand new! Super polite specialist, great attention to rims."
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-sky-500 focus:outline-none min-h-[80px]"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRateModalOpen(false)}
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 min-h-[46px] cursor-pointer"
                >
                  Done / Skip
                </button>
                <button
                  type="button"
                  onClick={handleRateSubmit}
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md min-h-[46px] transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Star size={16} className="fill-slate-950" />
                  <span>{isSubmitting ? 'Saving Rating...' : 'Submit Rating'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ─── MODAL 2: Customer Report Issue to Admin Modal ─────────── */}
        {feedbackModalOpen && selectedBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="stitch-card max-w-md w-full p-6 sm:p-7 space-y-5 shadow-2xl animate-scaleIn bg-white rounded-3xl border border-slate-200">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-sm">
                <AlertTriangle size={28} />
              </div>

              <div className="text-center space-y-1">
                <span className="text-[11px] font-black uppercase tracking-widest text-rose-700">
                  Issue Report &bull; Customer Care
                </span>
                <h3 className="text-xl font-black text-slate-900">
                  Report Issue to Admin
                </h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  If you are unsatisfied with the crew&apos;s work, submit feedback to our Operations Admin. The Admin will then schedule the crew to return and fix the issue.
                </p>
              </div>

              {/* Feedback Textarea */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 block">
                  Describe what needs correction or touch-up <span className="text-rose-600">*</span>
                </label>
                <textarea
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="e.g. Water spots left on the passenger windshield, wheels not fully degreased, or trunk interior missed."
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-rose-500 focus:outline-none min-h-[100px]"
                />
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-900 space-y-1">
                <strong className="block font-black uppercase tracking-wider text-amber-950">
                  What happens next?
                </strong>
                <p>
                  Operations Admin will review your feedback and schedule the crew to return on another day to finish the work.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFeedbackModalOpen(false)}
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 min-h-[46px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendFeedback}
                  disabled={isSubmitting || !feedbackText.trim()}
                  className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider shadow-md min-h-[46px] transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <AlertTriangle size={16} />
                  <span>{isSubmitting ? 'Sending...' : 'Report Issue to Admin'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CUS-11: Cancellation Confirmation Modal */}
        {cancelModalOpen && selectedBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="stitch-card max-w-md w-full p-6 space-y-4 shadow-2xl animate-scaleIn">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <AlertTriangle size={24} />
              </div>

              <div className="text-center space-y-1">
                <h3 className="text-lg font-black text-slate-900">
                  Are you sure you want to cancel?
                </h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Cancelling will release your reserved slot for {selectedBooking.appointment_date} ({selectedBooking.time_slot}) and notify our dispatch crew.
                </p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Vehicle:</span>
                  <span className="font-bold text-slate-800">
                    {selectedBooking.vehicle_make} {selectedBooking.vehicle_model}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Service:</span>
                  <span className="font-bold text-slate-800">{selectedBooking.service?.name}</span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 min-h-[44px]"
                >
                  Keep Appointment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedBooking.is_approved) {
                      setCancelModalOpen(false);
                      setCancelLockedModalOpen(true);
                    } else {
                      handleCancelBooking(selectedBooking.id);
                    }
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md min-h-[44px] cursor-pointer transition-all"
                >
                  Confirm Cancellation
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ─── MODAL 3B: Modern Cancellation Locked / Operations Policy Popup ─── */}
        {cancelLockedModalOpen && selectedBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-fadeIn">
            <div className="stitch-card max-w-lg w-full p-6 sm:p-7 space-y-5 shadow-2xl animate-scaleIn bg-white rounded-3xl border border-slate-200 relative overflow-hidden">
              {/* Amber Accent Top Bar */}
              <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600" />

              {/* Animated Lock Badge */}
              <div className="relative mx-auto w-16 h-16 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-600 flex items-center justify-center shadow-md">
                <Lock size={32} className="text-amber-600 animate-pulse" />
                <span className="absolute -top-1 -right-1 flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-amber-500 border-2 border-white"></span>
                </span>
              </div>

              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-black uppercase tracking-wider">
                  <ShieldCheck size={14} className="text-amber-700" />
                  <span>Operations Policy &bull; Cancellation Restricted</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Cancellation Locked by Operations
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  This appointment has already been confirmed and approved by Operations Dispatch. In accordance with FleetFoam scheduling policy <span className="font-bold text-slate-900">(&ldquo;Once approved, dili na ma cancel&rdquo;)</span>, confirmed bookings cannot be cancelled online to protect crew dispatch logistics.
                </p>
              </div>

              {/* Booking Snapshot Card */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="flex justify-between items-center text-slate-500">
                  <span className="font-semibold">Appointment ID:</span>
                  <span className="font-mono font-bold text-slate-800">#{selectedBooking.id}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span className="font-semibold">Vehicle:</span>
                  <span className="font-extrabold text-slate-900">
                    {selectedBooking.vehicle_make} {selectedBooking.vehicle_model} ({selectedBooking.vehicle_plate})
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span className="font-semibold">Service Package:</span>
                  <span className="font-bold text-slate-800">{selectedBooking.service?.name}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span className="font-semibold">Reserved Slot:</span>
                  <span className="font-bold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded">
                    {selectedBooking.appointment_date} &bull; {selectedBooking.time_slot}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-start gap-2 text-[11px] text-slate-500">
                  <Clock size={14} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>Mobile equipment, cleaning supplies, and route coordination have already been secured for this window.</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCancelLockedModalOpen(false);
                    setSupportModalOpen(true);
                  }}
                  className="w-full py-3.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer min-h-[44px] hover:scale-[1.01] active:scale-[0.99]"
                >
                  <PhoneCall size={16} /> Contact Dispatch Coordinator
                </button>
                <button
                  type="button"
                  onClick={() => setCancelLockedModalOpen(false)}
                  className="w-full py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors min-h-[44px] cursor-pointer"
                >
                  Understood &bull; Keep Appointment
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ─── MODAL 3C: Customer Support Hotline Modal ─── */}
        {supportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-fadeIn">
            <div className="stitch-card max-w-md w-full p-6 sm:p-7 space-y-5 shadow-2xl animate-scaleIn bg-white rounded-3xl border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-sky-400 via-sky-500 to-indigo-600" />
              <div className="w-14 h-14 rounded-2xl bg-sky-50 border-2 border-sky-200 text-sky-600 flex items-center justify-center mx-auto shadow-sm">
                <PhoneCall size={28} className="text-sky-600" />
              </div>

              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-sky-900 border border-sky-300 text-[11px] font-black uppercase tracking-wider">
                  <ShieldCheck size={13} className="text-sky-700" />
                  FleetFoam Support Desk
                </div>
                <h3 className="text-xl font-black text-slate-900">Customer Support</h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Need urgent changes or assistance with your appointment?
                </p>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Dispatch Hotline</span>
                    <span className="font-mono font-black text-sm text-slate-900">(02) 8888-FOAM</span>
                  </div>
                  <a
                    href="tel:0288883626"
                    className="px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-sm"
                  >
                    <PhoneCall size={12} /> Call Landline
                  </a>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Mobile Operations Desk</span>
                    <span className="font-mono font-black text-sm text-slate-900">+63 917 555 0192</span>
                  </div>
                  <a
                    href="tel:+639175550192"
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-sm"
                  >
                    <PhoneCall size={12} /> Call Mobile
                  </a>
                </div>

                <div className="p-3 bg-sky-50/70 rounded-xl border border-sky-200 text-[11px] text-sky-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Clock size={13} className="text-sky-700" /> Support Hours
                  </div>
                  <p className="text-slate-600">Monday &ndash; Sunday &bull; 7:00 AM &ndash; 7:00 PM (PHT)</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSupportModalOpen(false)}
                className="w-full py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors min-h-[44px] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* ─── MODAL 3D: Delete Record Confirmation Modal ─── */}
        {deleteTargetId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-fadeIn">
            <div className="stitch-card max-w-md w-full p-6 space-y-4 shadow-2xl animate-scaleIn bg-white rounded-3xl border border-slate-200">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-sm">
                <Trash2 size={26} className="text-rose-600" />
              </div>

              <div className="text-center space-y-1.5">
                <h3 className="text-lg font-black text-slate-900">
                  Remove Appointment Record?
                </h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Are you sure you want to permanently remove this past appointment record from your view? This action cannot be undone.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetId(null)}
                  className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 min-h-[44px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const idToDelete = deleteTargetId;
                    setDeleteTargetId(null);
                    mockDb.deleteBooking(idToDelete);
                    setActionToast('Past appointment record successfully removed from your history.');
                    setTimeout(() => setActionToast(null), 5000);
                    await loadBookings();
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shadow-md min-h-[44px] cursor-pointer transition-all hover:scale-[1.01] active:scale-[0.99]"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dedicated Customer Vehicle Inspection & Approval Popup Modal */}
        {approvalModalOpen && (selectedBooking || jobs.some((j) => j.status === 'AWAITING_APPROVAL')) && (() => {
          const awaitingJob = jobs.find((j) => j.status === 'AWAITING_APPROVAL') ||
                              mockDb.getJobs().find((j) => j.status === 'AWAITING_APPROVAL');
          const targetBooking = (selectedBooking?.status === 'AWAITING_APPROVAL' ? selectedBooking : null) ||
                                (awaitingJob?.booking as Booking) ||
                                selectedBooking;
          const targetJob = awaitingJob || (targetBooking ? jobs.find((j) => j.booking_id === targetBooking.id || j.id === targetBooking.id) : undefined);
          const specialistName = targetJob?.assignee?.name || awaitingJob?.assignee?.name || 'Detail Specialist';

          if (!targetBooking) return null;

          return (
            <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-900/75 backdrop-blur-md p-4 overflow-y-auto animate-fadeIn">
              <div className="stitch-card max-w-lg w-full p-6 sm:p-7 space-y-5 shadow-2xl border-2 border-purple-400 bg-white rounded-3xl animate-scaleIn my-8">
                {/* Header */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg ring-4 ring-purple-100">
                      <Sparkles size={24} className="text-amber-300 animate-pulse" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-purple-100 text-purple-900 border border-purple-200">
                        Customer Quality Sign-Off Required
                      </span>
                      <h3 className="text-lg font-black text-slate-900 mt-1 leading-tight">
                        Detail Specialist Finished Detailing Your Vehicle!
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setApprovalModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 text-base font-bold cursor-pointer rounded-lg hover:bg-slate-100"
                    title="Close popup"
                  >
                    ✕
                  </button>
                </div>

                {/* Service & Specialist Details Card */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="text-base font-extrabold text-slate-900">
                        {targetBooking.vehicle_make} {targetBooking.vehicle_model}
                      </h4>
                      <p className="text-xs font-semibold text-slate-600">
                        {targetBooking.service?.name || 'Full Mobile Detail Service'}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-slate-800 shadow-2xs">
                      {targetBooking.vehicle_plate}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/80 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Detail Specialist</span>
                      <span className="font-extrabold text-purple-800 flex items-center gap-1 mt-0.5">
                        <User size={13} />
                        {specialistName}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Location (PH)</span>
                      <span className="font-bold text-slate-700 truncate block mt-0.5">
                        {targetBooking.service_location}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Inspection Checklist */}
                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 text-xs text-slate-700 leading-relaxed space-y-2">
                  <div className="font-black text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    Specialist Detailing Checklist Complete
                  </div>
                  <ul className="text-[11px] text-slate-600 space-y-1 pl-1">
                    <li className="flex items-center gap-1.5 font-medium">
                      <span className="text-emerald-600 font-bold">✓</span> Exterior foam bath, hand shampoo wash & crystal window polish
                    </li>
                    <li className="flex items-center gap-1.5 font-medium">
                      <span className="text-emerald-600 font-bold">✓</span> Wheels, rims, tire gloss & engine bay inspection
                    </li>
                    <li className="flex items-center gap-1.5 font-medium">
                      <span className="text-emerald-600 font-bold">✓</span> Deep interior vacuum & dashboard sanitization
                    </li>
                  </ul>
                  <p className="text-[11px] text-slate-500 pt-1 border-t border-emerald-100">
                    As the customer, you have final authority. Specialist <strong className="text-slate-900">{specialistName}</strong> cannot complete this service without your approval.
                  </p>
                </div>

                {/* Action Decision Buttons */}
                <div className="space-y-2.5 pt-1">
                  <button
                    id="btn-popup-approve-work"
                    type="button"
                    disabled={isSubmitting}
                    onClick={async () => {
                      setApprovalModalOpen(false);
                      await handleApprove(targetJob?.id || targetBooking?.id);
                    }}
                    className="w-full min-h-[52px] py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg flex items-center justify-center gap-2.5 transition-all cursor-pointer ring-2 ring-emerald-400/50 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
                  >
                    <CheckCircle2 size={20} className="text-emerald-100 shrink-0" />
                    <span className="text-sm font-black">Approve Work & Rate Specialist</span>
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setApprovalModalOpen(false);
                        setFeedbackText('');
                        setFeedbackModalOpen(true);
                      }}
                      className="flex-1 py-3 px-4 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border-2 border-rose-300 hover:border-rose-400 font-black text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <AlertTriangle size={16} className="text-rose-600 shrink-0" />
                      <span>Report Issue</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setApprovalModalOpen(false)}
                      className="py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      Review on Dashboard
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </main>
      </div>
    </RoleGuard>
  );
}
