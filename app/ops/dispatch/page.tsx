'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Car,
  Clock,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  Users,
  ShieldCheck,
  Star,
  Trash2,
  PhoneCall,
  Hand,
  Calendar,
  X,
  Truck,
  ArrowLeft,
  Lock,
} from 'lucide-react';
import { Header } from '@/components/ui/Header';
import { Sidebar } from '@/components/ui/Sidebar';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Job, JobStatus, Profile } from '@/lib/types';
import { mockDb, NOTIFICATIONS_CHANGE_EVENT } from '@/lib/supabase';

export default function ActiveDispatchQueuePage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [assignmentToast, setAssignmentToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Revisit & Reschedule State
  const [rescheduleJob, setRescheduleJob] = useState<Job | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTimeSlot, setRescheduleTimeSlot] = useState<string>('09:00 AM - 11:00 AM');
  const [rescheduleCrewId, setRescheduleCrewId] = useState<string>('');
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);

  const loadData = () => {
    setIsRefreshing(true);
    const loadedJobs = mockDb.getJobs();
    const loadedProfiles = mockDb.getProfiles();

    // Sanitize any phantom crew accounts
    const sanitizedJobs = loadedJobs.map((job) => {
      if (job.assignee?.name === 'Carl Amil' || job.assigned_to === '32251872-73cb-47ee-8274-ae076bbfa924') {
        const marcus = loadedProfiles.find((p) => p.name.includes('Marcus'));
        return {
          ...job,
          assigned_to: marcus?.id || 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
          assignee: marcus || {
            id: 'fbf9ee78-d157-4541-a153-00a9fcaca1b8',
            email: 'crew@fleetfoam.com',
            name: 'Marcus Vance (Crew Specialist)',
            role: 'CREW' as const,
          },
        };
      }
      if (job.assignee?.name === 'Jaylord' || job.assigned_to === '9a744ca1-a1ba-4b73-bdf3-bee33c0bee99') {
        const jeric = loadedProfiles.find((p) => p.name.includes('JERIC'));
        return {
          ...job,
          assigned_to: jeric?.id || '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
          assignee: jeric || {
            id: '9745c6fb-04b5-4e3c-8177-80992f66a0f3',
            email: 'jeric@gmail.com',
            name: 'JERIC LLOYD RAMOS',
            role: 'CREW' as const,
          },
        };
      }
      return job;
    });

    setJobs(sanitizedJobs);
    setProfiles(loadedProfiles);
    setTimeout(() => setIsRefreshing(false), 250);
  };

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener(NOTIFICATIONS_CHANGE_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('fleetfoam_state_channel');
        bc.onmessage = () => handleUpdate();
      }
    } catch {}

    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGE_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      if (bc) bc.close();
    };
  }, []);

  const crewMembers = useMemo(
    () => profiles.filter((p) => p.role === 'CREW' && p.name !== 'Carl Amil' && p.name !== 'Jaylord'),
    [profiles]
  );

  // Check if a crew member has a conflict for a specific job's date & time
  const hasCrewConflict = (crewId: string, currentJob: Job) => {
    if (!crewId) return false;
    const targetDate = currentJob.booking?.appointment_date || currentJob.revisit_date;
    const targetSlot = currentJob.booking?.time_slot || currentJob.revisit_time_slot;
    if (!targetDate || !targetSlot) return false;

    return jobs.some(
      (j) =>
        j.id !== currentJob.id &&
        j.booking_id !== currentJob.booking_id &&
        j.assigned_to === crewId &&
        j.status !== 'COMPLETED' &&
        j.status !== 'CANCELLED' &&
        (j.booking?.appointment_date || j.revisit_date) === targetDate &&
        (j.booking?.time_slot || j.revisit_time_slot) === targetSlot
    );
  };

  // Crew Assignment Handler with Strict Conflict Validation ("Same time, same person DAPAT MAG ERROR!")
  const handleCrewAssign = (jobId: string, crewId: string) => {
    const targetJob = jobs.find((j) => j.id === jobId);
    if (!targetJob) return;

    if (crewId) {
      const selectedCrew = crewMembers.find((c) => c.id === crewId);
      const targetDate = targetJob.booking?.appointment_date || targetJob.revisit_date || 'scheduled date';
      const targetSlot = targetJob.booking?.time_slot || targetJob.revisit_time_slot || 'time slot';

      // Check for conflict
      const conflictingJob = jobs.find(
        (j) =>
          j.id !== targetJob.id &&
          j.booking_id !== targetJob.booking_id &&
          j.assigned_to === crewId &&
          j.status !== 'COMPLETED' &&
          j.status !== 'CANCELLED' &&
          (j.booking?.appointment_date || j.revisit_date) === targetDate &&
          (j.booking?.time_slot || j.revisit_time_slot) === targetSlot
      );

      if (conflictingJob) {
        setAssignmentToast({
          message: `❌ CREW CONFLICT: ${selectedCrew?.name || 'Specialist'} is already booked for order #${conflictingJob.id.substring(0, 8)} on ${targetDate} (${targetSlot})! Double-booking the same person at the same time is rejected.`,
          type: 'error',
        });
        setTimeout(() => setAssignmentToast(null), 8000);
        return;
      }
    }

    try {
      const updated = mockDb.assignCrew(jobId, crewId);
      loadData();

      if (crewId && updated?.assignee) {
        setAssignmentToast({
          message: `✅ Dispatched order #${jobId.substring(0, 8)} to ${updated.assignee.name}! Specialist and customer have been notified.`,
          type: 'success',
        });
      } else {
        setAssignmentToast({
          message: `Order #${jobId.substring(0, 8)} set to Unassigned.`,
          type: 'success',
        });
      }
      setTimeout(() => setAssignmentToast(null), 6000);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Assignment failed';
      setAssignmentToast({ message: `❌ ${errMsg}`, type: 'error' });
      setTimeout(() => setAssignmentToast(null), 8000);
    }
  };

  // Claim Request Approval with Conflict Check
  const handleAcceptClaim = (jobId: string) => {
    const res = mockDb.acceptJobClaim(jobId);
    if (res.success && res.job?.assignee) {
      setAssignmentToast({
        message: `✅ Claim Approved! Assigned order #${jobId.substring(0, 8)} to ${res.job.assignee.name}. Crew and customer notified.`,
        type: 'success',
      });
      loadData();
    } else {
      setAssignmentToast({
        message: `❌ ${res.error || 'Could not approve claim'}`,
        type: 'error',
      });
    }
    setTimeout(() => setAssignmentToast(null), 7000);
  };

  // Claim Request Denial
  const handleDenyClaim = (jobId: string) => {
    const res = mockDb.denyJobClaim(jobId);
    if (res.success) {
      setAssignmentToast({
        message: `Claim request for order #${jobId.substring(0, 8)} declined. Order remains open for manual dispatch.`,
        type: 'success',
      });
      loadData();
    }
    setTimeout(() => setAssignmentToast(null), 6000);
  };

  // Status Override
  const handleStatusOverride = (jobId: string, newStatus: JobStatus) => {
    mockDb.updateJobStatus(jobId, newStatus);
    loadData();
    setAssignmentToast({
      message: `Status for order #${jobId.substring(0, 8)} manually updated to ${newStatus}.`,
      type: 'success',
    });
    setTimeout(() => setAssignmentToast(null), 5000);
  };

  // Delete Job from Queue
  const handleDeleteJob = (jobId: string) => {
    if (confirm('Are you sure you want to delete and clear this job from the Active Dispatch Queue?')) {
      mockDb.deleteJob(jobId);
      loadData();
      setAssignmentToast({
        message: `🗑️ Job #${jobId.substring(0, 8)} permanently removed from dispatch queue.`,
        type: 'success',
      });
      setTimeout(() => setAssignmentToast(null), 5000);
    }
  };

  // Open Reschedule Modal
  const handleOpenReschedule = (job: Job) => {
    setRescheduleJob(job);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setRescheduleDate(tomorrow.toISOString().split('T')[0]);
    setRescheduleTimeSlot(job.booking?.time_slot || '09:00 AM - 11:00 AM');
    setRescheduleCrewId(job.assigned_to || '');
  };

  // Submit Reschedule Follow-up
  const handleConfirmReschedule = () => {
    if (!rescheduleJob || !rescheduleDate || !rescheduleTimeSlot) return;
    setRescheduleSubmitting(true);

    const res = mockDb.rescheduleFollowup(
      rescheduleJob.id,
      rescheduleDate,
      rescheduleTimeSlot,
      rescheduleCrewId || undefined
    );

    setRescheduleSubmitting(false);

    if (res.success) {
      const assignedCrew = profiles.find((p) => p.id === (rescheduleCrewId || rescheduleJob.assigned_to));
      setAssignmentToast({
        message: `📅 Follow-up visit scheduled for #${rescheduleJob.id.substring(0, 8)} on ${rescheduleDate} (${rescheduleTimeSlot}) with ${assignedCrew?.name || 'Assigned Specialist'}.`,
        type: 'success',
      });
      setRescheduleJob(null);
      loadData();
    } else {
      setAssignmentToast({
        message: `❌ ${res.error || 'Failed to schedule follow-up'}`,
        type: 'error',
      });
    }
    setTimeout(() => setAssignmentToast(null), 8000);
  };

  // Filter Jobs
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      // Status Filter
      if (filterStatus === 'UNASSIGNED') {
        if (job.assigned_to || job.status === 'CANCELLED') return false;
      } else if (filterStatus === 'CLAIMS') {
        if (job.claim_status !== 'PENDING') return false;
      } else if (filterStatus !== 'ALL') {
        if (job.status !== filterStatus) return false;
      }

      // Zone Filter
      if (selectedZone !== 'ALL') {
        const loc = job.booking?.service_location?.toLowerCase() || '';
        if (selectedZone === 'NCR' && !loc.includes('manila') && !loc.includes('taguig') && !loc.includes('makati') && !loc.includes('bgc') && !loc.includes('quezon') && !loc.includes('pasig')) return false;
        if (selectedZone === 'CEBU' && !loc.includes('cebu')) return false;
        if (selectedZone === 'DAVAO' && !loc.includes('davao')) return false;
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const make = job.booking?.vehicle_make?.toLowerCase() || '';
        const model = job.booking?.vehicle_model?.toLowerCase() || '';
        const plate = job.booking?.vehicle_plate?.toLowerCase() || '';
        const customer = (job.booking?.customer_name || '').toLowerCase();
        const specialist = (job.assignee?.name || '').toLowerCase();
        const location = (job.booking?.service_location || '').toLowerCase();
        const id = job.id.toLowerCase();

        if (
          !make.includes(q) &&
          !model.includes(q) &&
          !plate.includes(q) &&
          !customer.includes(q) &&
          !specialist.includes(q) &&
          !location.includes(q) &&
          !id.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [jobs, filterStatus, selectedZone, searchQuery]);

  // Counts
  const unassignedCount = jobs.filter((j) => !j.assigned_to && j.status !== 'CANCELLED').length;
  const claimsCount = jobs.filter((j) => j.claim_status === 'PENDING').length;
  const inProgressCount = jobs.filter((j) => j.status === 'IN_PROGRESS').length;
  const awaitingCount = jobs.filter((j) => j.status === 'AWAITING_APPROVAL').length;
  const completedCount = jobs.filter((j) => j.status === 'COMPLETED').length;
  const revisitCount = jobs.filter((j) => j.status === 'NEEDS_REVISIT').length;

  return (
    <RoleGuard allowedRoles={['OPERATIONS']}>
      <div className="min-h-screen bg-slate-subtle text-slate-800 flex flex-col font-sans">
        <Header />
        <Sidebar currentTab="dispatch" />

        <div className="lg:pl-64 flex-1">
          <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
            {/* Top Navigation & Breadcrumbs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Link
                    href="/ops"
                    className="text-xs font-bold text-slate-500 hover:text-slate-900 flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft size={14} /> Back to Operations Dashboard
                  </Link>
                  <span className="text-slate-300">•</span>
                  <span className="text-[10px] uppercase font-black tracking-widest text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200">
                    DISPATCH-01 • ACTIVE QUEUE
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 flex items-center gap-2.5">
                  <Truck className="text-sky-600 shrink-0" size={28} />
                  Active Dispatch Queue
                </h1>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  Interactive Fleet Command Center — Assign crew specialists, resolve claim requests, manage touch-ups, and override job lifecycle status.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadData}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                >
                  <RefreshCw size={13} className={isRefreshing ? 'animate-spin text-sky-600' : 'text-slate-400'} />
                  <span>Refresh Queue</span>
                </button>
              </div>
            </div>

            {/* Notification Banner / Error Toast */}
            {assignmentToast && (
              <div
                className={`p-4 rounded-2xl flex items-center justify-between gap-3 shadow-md animate-fadeIn transition-all border ${
                  assignmentToast.type === 'error'
                    ? 'bg-rose-50 border-rose-300 text-rose-950 ring-2 ring-rose-200'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                }`}
              >
                <div className="flex items-center gap-3">
                  {assignmentToast.type === 'error' ? (
                    <AlertTriangle size={22} className="text-rose-600 shrink-0 animate-bounce" />
                  ) : (
                    <CheckCircle2 size={22} className="text-emerald-600 shrink-0" />
                  )}
                  <p className="text-xs font-bold leading-relaxed">{assignmentToast.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignmentToast(null)}
                  className="text-slate-600 hover:text-slate-900 text-xs font-black p-1 shrink-0 cursor-pointer"
                  aria-label="Dismiss toast"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Quick Status KPI Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <button
                type="button"
                onClick={() => setFilterStatus('ALL')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  filterStatus === 'ALL'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block opacity-70">Total in Queue</span>
                <span className="text-xl font-black mt-1 block">{jobs.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterStatus('UNASSIGNED')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  filterStatus === 'UNASSIGNED'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-amber-300'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block text-amber-600">Unassigned</span>
                <span className="text-xl font-black mt-1 block">{unassignedCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterStatus('CLAIMS')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  filterStatus === 'CLAIMS'
                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-purple-300'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block text-purple-600">Claims Pending</span>
                <span className="text-xl font-black mt-1 block">{claimsCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterStatus('IN_PROGRESS')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  filterStatus === 'IN_PROGRESS'
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-sky-300'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block text-sky-600">In Progress</span>
                <span className="text-xl font-black mt-1 block">{inProgressCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterStatus('AWAITING_APPROVAL')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  filterStatus === 'AWAITING_APPROVAL'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-purple-300'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block text-purple-600">In Inspection</span>
                <span className="text-xl font-black mt-1 block">{awaitingCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterStatus('COMPLETED')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  filterStatus === 'COMPLETED'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block text-emerald-600">Completed</span>
                <span className="text-xl font-black mt-1 block">{completedCount}</span>
              </button>
            </div>

            {/* Filter and Search Controls */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="relative w-full md:w-80">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search vehicle, plate, customer, location..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-end">
                {/* Zone Filter */}
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                  <Filter size={13} className="text-slate-400" />
                  <span>Region:</span>
                  <select
                    value={selectedZone}
                    onChange={(e) => setSelectedZone(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="ALL">All Regions (NCR, Cebu, Davao)</option>
                    <option value="NCR">Metro Manila (NCR)</option>
                    <option value="CEBU">Cebu Metro</option>
                    <option value="DAVAO">Davao City</option>
                  </select>
                </div>

                {/* Reset Filters */}
                {(filterStatus !== 'ALL' || selectedZone !== 'ALL' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterStatus('ALL');
                      setSelectedZone('ALL');
                      setSearchQuery('');
                    }}
                    className="text-xs font-bold text-sky-700 hover:text-sky-900 px-2 py-1 underline cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            </div>

            {/* Queue List of Orders */}
            {filteredJobs.length === 0 ? (
              <div className="stitch-card p-12 text-center border-2 border-dashed border-slate-200 bg-white shadow-xs rounded-2xl">
                <div className="w-14 h-14 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto mb-3 border border-sky-100 shadow-xs">
                  <Car size={30} />
                </div>
                <h3 className="text-base font-black text-slate-900">No Matching Orders in Dispatch Queue</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                  No orders matched your current filter criteria. Change filters or wait for new bookings from the customer portal.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {filteredJobs.map((job) => {
                  const effectiveAssignedTo =
                    job.assigned_to === '32251872-73cb-47ee-8274-ae076bbfa924' || job.assignee?.name === 'Carl Amil'
                      ? crewMembers.find((c) => c.name.includes('Marcus'))?.id || ''
                      : job.assigned_to === '9a744ca1-a1ba-4b73-bdf3-bee33c0bee99' || job.assignee?.name === 'Jaylord'
                      ? crewMembers.find((c) => c.name.includes('JERIC'))?.id || ''
                      : job.assigned_to || '';

                  return (
                    <div
                      key={job.id}
                      id={`job-card-${job.id}`}
                      className={`stitch-card p-6 border transition-all shadow-sm space-y-4 rounded-2xl ${
                        !job.assigned_to && job.status !== 'CANCELLED'
                          ? 'border-amber-300 bg-amber-50/20 ring-1 ring-amber-200'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      {/* Card Top: Service & Vehicle */}
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                              #{job.id.substring(0, 8)}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              {job.booking?.service?.name || 'Detailing Service'}
                            </span>
                            {!job.assigned_to && job.status !== 'CANCELLED' && (
                              <span className="text-[10px] font-black text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
                                {job.claim_status === 'PENDING' ? '✋ Claim Requested' : '⚠️ Needs Crew Assignment'}
                              </span>
                            )}
                          </div>
                          <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                            {job.booking?.vehicle_make} {job.booking?.vehicle_model}
                          </h3>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="text-xs font-mono font-bold px-2 py-0.5 bg-slate-900 text-white rounded inline-block">
                              PLATE: {job.booking?.vehicle_plate || 'NO-PLATE'}
                            </span>
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              ₱{job.booking?.service?.price?.toLocaleString() || '1,899'} PHP
                            </span>
                            {(job.customer_phone || job.booking?.customer_phone) && (
                              <a
                                href={`tel:${job.customer_phone || job.booking?.customer_phone}`}
                                className="text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 px-2 py-0.5 rounded border border-sky-200 flex items-center gap-1 transition-colors"
                                title="Customer Contact Number - Click to Call"
                              >
                                <PhoneCall size={12} className="text-sky-600" />
                                <span>{job.customer_phone || job.booking?.customer_phone}</span>
                              </a>
                            )}
                            {(job.is_approved || job.booking?.is_approved) && job.status !== 'CANCELLED' && (
                              <span className="text-[10px] font-black uppercase text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded flex items-center gap-1 shadow-2xs">
                                <Lock size={10} className="text-emerald-700" /> Approved &bull; Locked
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <StatusBadge status={job.status} size="md" />
                          {job.status === 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteJob(job.id)}
                              className="px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 hover:text-rose-900 border border-rose-300 font-bold text-xs flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                              title="Clear completed job from active dispatch queue"
                            >
                              <Trash2 size={13} className="text-rose-600" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Service Location & Schedule */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 text-slate-700">
                        <div>
                          <span className="text-slate-400 font-bold flex items-center gap-1">
                            <MapPin size={12} className="text-rose-500" /> Service Location (PH)
                          </span>
                          <span className="font-bold text-slate-900 truncate block mt-0.5">
                            {job.booking?.service_location || 'Service Address Not Provided'}
                          </span>
                          {job.booking?.city && (
                            <span className="text-[11px] text-slate-500 font-medium">
                              {job.booking.city}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold flex items-center gap-1">
                            <Clock size={12} className="text-sky-600" /> Schedule Window
                          </span>
                          <span className="font-bold text-slate-900 block mt-0.5">
                            {job.booking?.appointment_date} ({job.booking?.time_slot})
                          </span>
                        </div>
                      </div>

                      {/* Revisit Notification Banner if NEEDS_REVISIT */}
                      {job.status === 'NEEDS_REVISIT' && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <AlertTriangle size={16} className="text-rose-600" />
                              <span className="text-xs font-black uppercase tracking-wider text-rose-950">
                                Customer Dissatisfaction Feedback
                              </span>
                            </div>
                            {job.revisit_count ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-rose-200 text-rose-900 rounded font-mono">
                                Revisit Cycle #{job.revisit_count}
                              </span>
                            ) : null}
                          </div>
                          <div className="bg-white/90 p-2.5 rounded-lg border border-rose-200 text-xs text-rose-900">
                            <span className="font-bold text-[10px] uppercase text-rose-600 block mb-0.5">
                              Customer Reported:
                            </span>
                            <p className="italic font-medium">
                              &ldquo;{job.customer_feedback || 'Customer was not satisfied with the work and requested a touch-up visit.'}&rdquo;
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenReschedule(job)}
                            className="w-full min-h-[38px] px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                          >
                            <Calendar size={15} /> Re-schedule Follow-up Day for this Crew
                          </button>
                        </div>
                      )}

                      {/* Awaiting Customer Inspection Banner */}
                      {job.status === 'AWAITING_APPROVAL' && (
                        <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-purple-950 text-xs flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Clock size={16} className="text-purple-600 animate-spin shrink-0" />
                            <div>
                              <span className="font-black uppercase tracking-wider text-[11px] block text-purple-950">
                                Crew Finished Detailing
                              </span>
                              <span className="text-purple-800 text-[11px]">
                                Awaiting customer inspection and approval in Customer Portal.
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] font-black uppercase px-2.5 py-1 bg-purple-200 text-purple-900 rounded-lg shrink-0">
                            In Inspection
                          </span>
                        </div>
                      )}

                      {/* Rating & Review if COMPLETED */}
                      {job.status === 'COMPLETED' && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] flex items-center gap-1">
                              <ShieldCheck size={12} className="text-emerald-600" /> Customer Approval &amp; Rating
                            </span>
                            {job.rating ? (
                              <div className="flex items-center gap-1 text-amber-500 font-black">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    size={13}
                                    className={i < (job.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}
                                  />
                                ))}
                                <span className="ml-1 text-xs text-slate-900 font-extrabold">{job.rating}/5</span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-emerald-700 bg-emerald-100 font-bold px-2 py-0.5 rounded">
                                Approved by Customer
                              </span>
                            )}
                          </div>
                          {job.review && (
                            <p className="text-xs text-slate-700 italic bg-white p-2 rounded border border-slate-200">
                              &ldquo;{job.review}&rdquo;
                            </p>
                          )}
                        </div>
                      )}

                      {/* Dispatch Actions & Crew Assignment Dropdown */}
                      <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        {/* Assignment Control */}
                        <div className="flex-1">
                          {job.status === 'COMPLETED' ? (
                            <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-300 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-950">
                              <span className="truncate text-emerald-900">
                                Specialist: <strong>{job.assignee?.name || 'Crew Specialist'}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteJob(job.id)}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white font-black text-[10px] uppercase rounded-lg shadow-xs flex items-center gap-1 transition-all cursor-pointer"
                              >
                                <Trash2 size={11} /> Delete
                              </button>
                            </div>
                          ) : job.claim_status === 'PENDING' && !job.assigned_to ? (
                            <div className="flex items-center justify-between gap-2 bg-amber-50 border-2 border-amber-400 px-3 py-1.5 rounded-xl shadow-xs">
                              <div className="flex items-center gap-1.5 text-xs text-amber-950 font-bold truncate">
                                <Hand size={14} className="text-amber-600 shrink-0 animate-bounce" />
                                <span className="truncate">
                                  Claim: <strong>{job.claim_requester?.name || 'Specialist'}</strong>
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleAcceptClaim(job.id)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] uppercase rounded-lg shadow-xs flex items-center gap-1 cursor-pointer"
                                  title="Approve claim and assign specialist"
                                >
                                  <CheckCircle2 size={13} /> Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDenyClaim(job.id)}
                                  className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-[11px] uppercase rounded-lg cursor-pointer"
                                  title="Decline claim"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1">
                                <Users size={12} className="text-sky-600" /> Assign Crew Specialist:
                              </label>
                              <select
                                value={effectiveAssignedTo}
                                onChange={(e) => handleCrewAssign(job.id, e.target.value)}
                                className="w-full rounded-xl px-2.5 py-1.5 text-xs font-bold bg-slate-50 border border-slate-300 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
                              >
                                <option value="">-- Unassigned (Select Specialist) --</option>
                                {crewMembers.map((cm) => {
                                  const isConflict = hasCrewConflict(cm.id, job);
                                  return (
                                    <option
                                      key={cm.id}
                                      value={cm.id}
                                      className={isConflict ? 'text-amber-800 font-semibold' : ''}
                                    >
                                      {cm.name} {isConflict ? '⚠️ [Already Booked at this Slot]' : ''}
                                    </option>
                                  );
                                })}
                                {effectiveAssignedTo &&
                                  !crewMembers.some((cm) => cm.id === effectiveAssignedTo) && (
                                    <option value={effectiveAssignedTo}>
                                      {job.assignee?.name || 'Assigned Specialist'}
                                    </option>
                                  )}
                              </select>
                            </div>
                          )}
                        </div>

                        {/* Status Progression Override */}
                        {job.status !== 'COMPLETED' && (
                          <div className="space-y-1 shrink-0 sm:w-44">
                            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">
                              Lifecycle Override:
                            </label>
                            <select
                              value={job.status}
                              onChange={(e) => handleStatusOverride(job.id, e.target.value as JobStatus)}
                              className="w-full rounded-xl px-2 py-1.5 text-xs font-bold bg-white border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
                            >
                              <option value="SCHEDULED">SCHEDULED</option>
                              <option value="IN_PROGRESS">IN_PROGRESS</option>
                              <option value="AWAITING_APPROVAL">AWAITING_APPROVAL</option>
                              <option value="COMPLETED">COMPLETED</option>
                              <option value="NEEDS_REVISIT">NEEDS_REVISIT</option>
                              <option value="CANCELLED">CANCELLED</option>
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </div>

        {/* Revisit / Reschedule Modal */}
        {rescheduleJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-scaleUp">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                    <Calendar size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">Schedule Follow-up Revisit</h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Order #{rescheduleJob.id.substring(0, 8)} • {rescheduleJob.booking?.vehicle_make} {rescheduleJob.booking?.vehicle_model}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRescheduleJob(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Customer Feedback Quoted */}
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-950 space-y-1">
                <span className="font-bold text-[10px] uppercase text-rose-600 block">Reported Feedback:</span>
                <p className="italic font-medium">
                  &ldquo;{rescheduleJob.customer_feedback || 'Customer requested touch-up detailing.'}&rdquo;
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Select Follow-up Date:</label>
                  <input
                    type="date"
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Select Time Slot Window:</label>
                  <select
                    value={rescheduleTimeSlot}
                    onChange={(e) => setRescheduleTimeSlot(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="08:00 AM - 09:30 AM">08:00 AM - 09:30 AM</option>
                    <option value="09:30 AM - 11:00 AM">09:30 AM - 11:00 AM</option>
                    <option value="11:00 AM - 12:30 PM">11:00 AM - 12:30 PM</option>
                    <option value="01:30 PM - 03:00 PM">01:30 PM - 03:00 PM</option>
                    <option value="03:00 PM - 04:30 PM">03:00 PM - 04:30 PM</option>
                    <option value="04:30 PM - 06:00 PM">04:30 PM - 06:00 PM</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Specialist:</label>
                  <select
                    value={rescheduleCrewId}
                    onChange={(e) => setRescheduleCrewId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="">-- Same Specialist (Original) --</option>
                    {crewMembers.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRescheduleJob(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={rescheduleSubmitting || !rescheduleDate}
                  onClick={handleConfirmReschedule}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {rescheduleSubmitting ? 'Scheduling...' : 'Confirm Revisit Appointment'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
