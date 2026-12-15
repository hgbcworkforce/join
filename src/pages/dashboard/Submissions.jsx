import { useState, useEffect, useCallback } from 'react';
import API from '../../api/axios';
import { getMembershipInterestLabel } from '../../data/membershipInterest';
import { useAuth } from '../../context/useAuth';
import { USER_ROLE } from '../../../shared/userRoles.js';
import SubmissionModal from '../../components/dashboard/SubmissionModal';
import SubmissionPdfExport from '../../components/dashboard/SubmissionPdfExport';
import { 
  FaChevronLeft, 
  FaChevronRight, 
  FaFileExport, 
  FaFilter, 
  FaMagnifyingGlass,
  FaCheck,
  FaClock,
  FaTrashCan,
  FaCircleCheck,
  FaCircleExclamation,
  FaRotate
} from 'react-icons/fa6';

const Submissions = () => {
  const { user } = useAuth();
  const [data, setData] = useState([]);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [deleteModalSubmission, setDeleteModalSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [assigningId, setAssigningId] = useState(null);
  const [assignableMembers, setAssignableMembers] = useState([]);

  // Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [followUpFilter, setFollowUpFilter] = useState(""); // "", "contacted", "pending"
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  // Pagination States
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const recordsPerPage = 10;

  // Toast / Feedback State
  const [alert, setAlert] = useState(null);

  const showAlert = (type, message) => {
    setAlert({ type, message });
    setTimeout(() => {
      setAlert(null);
    }, 4000);
  };

  const userRole = user?.role?.toLowerCase();
  const isAdmin = userRole === USER_ROLE.ADMIN;
  const isTeamMember = userRole === USER_ROLE.TEAM_MEMBER;
  const canViewAllSubmissions = isAdmin || userRole === USER_ROLE.PASTOR;
  const canUpdateFollowUp = [USER_ROLE.ADMIN, USER_ROLE.PASTOR, USER_ROLE.TEAM_MEMBER].includes(userRole);

  const filterDateFrom = dateFrom || dateTo;
  const filterDateTo = dateTo || dateFrom;
  const nPages = Math.ceil(totalRecords / recordsPerPage);

  const getStatusBadge = (status) => {
    const styles = {
      student: "bg-blue-50 text-blue-700 border-blue-100",
      professional: "bg-purple-50 text-purple-700 border-purple-100",
      other: "bg-slate-50 text-slate-700 border-slate-100"
    };
    return styles[status?.toLowerCase()] || styles.other;
  };

  // Fetch Submissions Data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`/first-timers`, {
        params: {
          page: currentPage,
          limit: recordsPerPage,
          search: searchTerm,
          status: statusFilter,
          followUpStatus: followUpFilter,
          dateFrom: filterDateFrom,
          dateTo: filterDateTo,
        }
      });
      
      setData(res.data?.data || []);
      
      if (res.data?.pagination?.total !== undefined) {
        setTotalRecords(res.data.pagination.total);
      } else {
        const totalHeader = res.headers["x-total-count"] || res.headers["X-Total-Count"];
        if (totalHeader) setTotalRecords(Number(totalHeader));
      }
    } catch (error) {
      console.error("Fetch failed", error);
      showAlert('error', error.response?.data?.message || "Failed to load submissions.");
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm, statusFilter, followUpFilter, filterDateFrom, filterDateTo]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchData();
    }, 350);

    return () => clearTimeout(delayDebounceFn);
  }, [fetchData]);

  useEffect(() => {
    if (!canViewAllSubmissions) return;

    let active = true;
    API.get('/users')
      .then((res) => {
        if (active) {
          setAssignableMembers((res.data?.data || []).filter((member) => member.role === USER_ROLE.TEAM_MEMBER));
        }
      })
      .catch((error) => {
        if (active) {
          showAlert('error', error.response?.data?.message || 'Failed to load team members for assignment.');
        }
      });

    return () => {
      active = false;
    };
  }, [canViewAllSubmissions]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await fetchData();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1); 
  };


  const handleDateFromChange = (e) => {
    const value = e.target.value;
    setDateFrom(value);
    if (dateTo && value > dateTo) setDateTo("");
    setCurrentPage(1);
  };

  const handleDateToChange = (e) => {
    const value = e.target.value;
    setDateTo(value);
    if (dateFrom && value < dateFrom) setDateFrom("");
    setCurrentPage(1);
  };

  const clearDateRange = () => {
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
  };

  // Toggle Follow-up Status (Admin only)
  const handleToggleFollowed = async (submission, followUpInteraction, e) => {

    if (e) e.stopPropagation();
    if (!canUpdateFollowUp) return null;

    const currentStatus = submission.followUpStatus?.toLowerCase();
    const isCurrentlyFollowed = currentStatus === 'contacted' || currentStatus === 'followed' || currentStatus === 'integrated';
    const newStatus = isCurrentlyFollowed ? 'pending' : 'contacted';

    setUpdatingId(submission.id);

    try {
      const response = await API.patch(`/first-timers/${submission.id}`, {
        followUpStatus: newStatus,
        ...(followUpInteraction ? { followUpInteraction } : {}),
      });

      // Optimistic update in UI
      setData(prev => prev.map(item => {
        if (item.id === submission.id) {
          return { ...item, followUpStatus: newStatus };
        }
        return item;
      }));

      // Update selectedSubmission if open in modal
      if (selectedSubmission?.id === submission.id) {
        setSelectedSubmission(prev => ({ ...prev, followUpStatus: newStatus }));
      }

      showAlert(
        'success', 
        newStatus === 'contacted' 
          ? `Marked "${submission.fullName}" as Followed Up!` 
          : `Marked "${submission.fullName}" as Follow-up Pending.`
      );
      return response.data?.interaction || null;
    } catch (error) {
      console.error("Status update failed:", error);
      showAlert('error', error.response?.data?.message || "Failed to update follow-up status.");
      return null;
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAssignmentChange = async (submission, assignedTo) => {
    setAssigningId(submission.id);
    try {
      await API.patch(`/first-timers/${submission.id}`, {
        assignedTo: assignedTo || null,
      });
      setData((prev) => prev.map((item) => (
        item.id === submission.id ? { ...item, assignedTo: assignedTo || null } : item
      )));
      if (selectedSubmission?.id === submission.id) {
        setSelectedSubmission((prev) => ({ ...prev, assignedTo: assignedTo || null }));
      }
      showAlert('success', 'Submission assignment updated.');
    } catch (error) {
      showAlert('error', error.response?.data?.message || 'Failed to update submission assignment.');
    } finally {
      setAssigningId(null);
    }
  };

  // Delete Submission Action (Admin only)
  const handleDeleteSubmission = async () => {
    if (!deleteModalSubmission || !isAdmin) return;

    const target = deleteModalSubmission;
    setDeletingId(target.id);

    try {
      await API.delete(`/first-timers/${target.id}`);
      
      setData(prev => prev.filter(item => item.id !== target.id));
      setTotalRecords(prev => Math.max(0, prev - 1));
      setDeleteModalSubmission(null);

      if (selectedSubmission?.id === target.id) {
        setSelectedSubmission(null);
      }

      showAlert('success', `Submission for "${target.fullName}" was removed successfully.`);
    } catch (error) {
      console.error("Delete failed:", error);
      showAlert('error', error.response?.data?.message || "Failed to delete submission.");
    } finally {
      setDeletingId(null);
    }
  };

  // Export CSV
  const handleExportCSV = async () => {
    setIsExporting(true);
    try {
      const response = await API.get("/first-timers/export", {
        responseType: "blob",
        params: {
          search: searchTerm,
          status: statusFilter,
          followUpStatus: followUpFilter,
          dateFrom: filterDateFrom,
          dateTo: filterDateTo,
        },
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `hgbc_first_timers_${new Date().toISOString().split("T")[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      showAlert('success', "Filtered submissions exported to CSV successfully.");
    } catch (error) {
      console.error("CSV Export failed", error);
      showAlert('error', "Failed to export CSV. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      
      {/* Toast Alert Banner */}
      {alert && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl border text-sm font-semibold animate-in slide-in-from-top-4 duration-300 ${
          alert.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 shadow-emerald-500/10' 
            : 'bg-red-50 text-red-800 border-red-200 shadow-red-500/10'
        }`}>
          {alert.type === 'success' ? <FaCircleCheck className="text-emerald-600" /> : <FaCircleExclamation className="text-red-600" />}
          <span>{alert.message}</span>
        </div>
      )}

      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">Submissions</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {canViewAllSubmissions
              ? 'Review and manage incoming first timer and guest registrations.'
              : 'Review and follow up on submissions assigned to you.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer min-h-[42px]"
          >
            <FaRotate className={`text-xs ${isRefreshing ? 'animate-spin text-orange-600' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          {isAdmin && (
            <>
              <button
                onClick={handleExportCSV}
                disabled={isExporting}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md shadow-orange-600/20 disabled:opacity-50 cursor-pointer min-h-[42px]"
              >
                <FaFileExport className="text-xs" />
                <span>{isExporting ? "Exporting..." : "Export CSV"}</span>
              </button>
              <SubmissionPdfExport
                search={searchTerm}
                status={statusFilter}
                followUpStatus={followUpFilter}
                dateFrom={filterDateFrom}
                dateTo={filterDateTo}
                assignableMembers={assignableMembers}
                onAlert={showAlert}
              />
            </>
          )}
        </div>
      </div>

      {/* Quick Follow-up Status Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-thin">
        <button
          onClick={() => { setFollowUpFilter(""); setCurrentPage(1); }}
          className={`shrink-0 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            followUpFilter === ""
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          All Submissions ({totalRecords})
        </button>

        <button
          onClick={() => { setFollowUpFilter("pending"); setCurrentPage(1); }}
          className={`shrink-0 flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            followUpFilter === "pending"
              ? 'bg-amber-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-amber-700 hover:bg-amber-50'
          }`}
        >
          <FaClock className="text-[11px]" />
          <span>Pending Follow-up</span>
        </button>

        <button
          onClick={() => { setFollowUpFilter("contacted"); setCurrentPage(1); }}
          className={`shrink-0 flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            followUpFilter === "contacted"
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-emerald-700 hover:bg-emerald-50'
          }`}
        >
          <FaCheck className="text-[11px]" />
          <span>Followed Up</span>
        </button>
      </div>

      {/* Polished Search & Actions Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="relative w-full md:w-80 group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <FaMagnifyingGlass className="text-slate-400 group-focus-within:text-orange-600 transition-colors" />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={handleSearchChange}
              placeholder="Search name, email or phone..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 transition-all shadow-sm"
            />
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
              From
              <input
                aria-label="Submission date from"
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={handleDateFromChange}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
              To
              <input
                aria-label="Submission date to"
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={handleDateToChange}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm"
              />
            </label>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={clearDateRange}
                className="min-h-[42px] rounded-xl px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Clear dates
              </button>
            )}
          </div>
          <p className="w-full text-xs text-slate-500 sm:-mt-2">
            One date filters that day; set both dates for a range. Uses Africa/Lagos time.
          </p>
        </div>

        <div className="flex items-center gap-3 relative self-start md:self-auto">
          {/* Category Filter Dropdown */}
          <div className="relative">
            <button 
              onClick={() => setShowFilterDropdown(!showFilterDropdown)}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 bg-white border ${statusFilter ? 'border-orange-500 text-orange-600 bg-orange-50/50' : 'border-slate-200 text-slate-600'} rounded-xl text-xs sm:text-sm font-semibold hover:bg-slate-50 transition-all cursor-pointer min-h-[42px]`}
            >
              <FaFilter className="text-xs" /> 
              <span>{statusFilter ? `Category: ${statusFilter}` : 'Filter Category'}</span>
            </button>

            {showFilterDropdown && (
              <div className="absolute left-0 md:left-auto md:right-0 mt-2 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 py-2">
                <button
                  onClick={() => { setStatusFilter(""); setShowFilterDropdown(false); setCurrentPage(1); }}
                  className={`w-full text-left px-4 py-2 text-xs font-semibold hover:bg-slate-50 ${!statusFilter ? 'text-orange-600 font-bold' : 'text-slate-600'}`}
                >
                  All Categories
                </button>
                <button
                  onClick={() => { setStatusFilter("student"); setShowFilterDropdown(false); setCurrentPage(1); }}
                  className={`w-full text-left px-4 py-2 text-xs font-semibold hover:bg-slate-50 ${statusFilter === 'student' ? 'text-orange-600 font-bold' : 'text-slate-600'}`}
                >
                  Student
                </button>
                <button
                  onClick={() => { setStatusFilter("professional"); setShowFilterDropdown(false); setCurrentPage(1); }}
                  className={`w-full text-left px-4 py-2 text-xs font-semibold hover:bg-slate-50 ${statusFilter === 'professional' ? 'text-orange-600 font-bold' : 'text-slate-600'}`}
                >
                  Professional
                </button>
                <button
                  onClick={() => { setStatusFilter("other"); setShowFilterDropdown(false); setCurrentPage(1); }}
                  className={`w-full text-left px-4 py-2 text-xs font-semibold hover:bg-slate-50 ${statusFilter === 'other' ? 'text-orange-600 font-bold' : 'text-slate-600'}`}
                >
                  Other
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200">
          <table className="w-full min-w-[980px] text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100">
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest">Guest Name</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest">Gender</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest">Status</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest">Occupation</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest">Membership Interest</th>
                {canViewAllSubmissions && (
                  <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest">Assigned To</th>
                )}
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest text-center">Follow-up Status</th>
                {canUpdateFollowUp && (
                  <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest text-right">
                    {isAdmin ? 'Admin Actions' : 'Follow-up Action'}
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [...Array(6)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6 + Number(canViewAllSubmissions) + Number(canUpdateFollowUp)} className="px-4 sm:px-6 py-4">
                      <div className="h-9 bg-slate-100 rounded-xl w-full" />
                    </td>
                  </tr>
                ))
              ) : data.length > 0 ? (
                data.map((submission) => {
                  const followUp = submission.followUpStatus?.toLowerCase();
                  const isFollowed = followUp === 'contacted' || followUp === 'followed' || followUp === 'integrated';
                  const isUpdating = updatingId === submission.id;

                  return (
                    <tr 
                      key={submission.id} 
                      className="hover:bg-orange-50/20 transition-colors group cursor-pointer"
                      onClick={() => setSelectedSubmission(submission)}
                    >
                      {/* Name & Avatar */}
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4">
                            <span className="font-bold text-slate-800 text-sm group-hover:text-orange-600 transition-colors block">
                              {submission?.fullName}
                            </span>
                      </td>

                      {/* Gender & DOB */}
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4">
                          <span className="text-sm font-medium text-slate-700 capitalize">{submission?.gender || '---'}</span>
                      </td>

                      {/* Contact Info */}
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4">
                        <span className={`inline-block px-2 py-0.5 text-[9px] font-bold rounded-md border uppercase tracking-wider mt-0.5 ${getStatusBadge(submission?.status)}`}>
                              {submission?.status}
                            </span>
                      </td>

                      {/* Category Details */}
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-slate-700 truncate max-w-[170px]">
                            {submission?.studentFaculty || submission?.professionalOrganization || submission?.professionalOccupation || submission?.otherStatus || '---'}
                          </span>
                          <span className="text-[11px] text-slate-400 italic">
                            {submission?.studentDepartment || submission?.studentLevel}
                          </span>
                        </div>
                      </td>

                      {/* Membership Interest */}
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-sm text-slate-700">
                        {getMembershipInterestLabel(submission?.membershipInterest)}
                      </td>

                      {canViewAllSubmissions && (
                        <td className="px-4 sm:px-6 py-3.5 sm:py-4" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={submission.assignedTo || ''}
                            onChange={(e) => handleAssignmentChange(submission, e.target.value)}
                            disabled={assigningId === submission.id}
                            aria-label={`Assign ${submission.fullName}`}
                            className="max-w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 disabled:opacity-50"
                          >
                            <option value="">Unassigned</option>
                            {assignableMembers.map((member) => (
                              <option key={member.id} value={member.id} disabled={!member.isActive}>
                                {member.fullName}{member.isActive ? '' : ' (inactive)'}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}

                      {/* Follow-up Status */}
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-center">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full border transition-all ${
                          isFollowed
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-amber-100 text-amber-800 border-amber-200'
                        }`}>
                          {isFollowed ? (
                            <>
                              <FaCircleCheck className="text-emerald-600 text-xs" />
                              <span>Followed</span>
                            </>
                          ) : (
                            <>
                              <FaClock className="text-amber-600 text-xs" />
                              <span>Pending</span>
                            </>
                          )}
                        </span>
                      </td>

                      {/* Admin Actions */}
                      {canUpdateFollowUp && (
                        <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            
                            {/* Toggle Followed Button */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isTeamMember && !isFollowed) {
                                  setSelectedSubmission(submission);
                                  return;
                                }
                                handleToggleFollowed(submission, undefined, e);
                              }}
                              disabled={isUpdating}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border shadow-sm cursor-pointer min-h-[36px] ${
                                isFollowed
                                  ? 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300'
                                  : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 shadow-emerald-500/10'
                              }`}
                              title={isFollowed
                                ? "Click to set back to Pending"
                                : isTeamMember
                                  ? "Open interaction details to mark as Followed"
                                  : "Click to mark as Followed"}
                            >
                              {isUpdating ? (
                                <FaRotate className="text-xs animate-spin" />
                              ) : (
                                <FaCheck className="text-xs" />
                              )}
                              <span>{isFollowed
                                ? 'Followed'
                                : isTeamMember
                                  ? 'Record Interaction'
                                  : 'Mark Followed'}</span>
                            </button>

                            {isAdmin && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteModalSubmission(submission);
                                }}
                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl border border-slate-200 hover:border-red-200 transition-all cursor-pointer shadow-sm min-h-[36px] min-w-[36px] flex items-center justify-center"
                                title="Delete Submission"
                              >
                                <FaTrashCan className="text-xs" />
                              </button>
                            )}

                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6 + Number(canViewAllSubmissions) + Number(canUpdateFollowUp)} className="text-center py-16 text-slate-400 font-medium text-sm">
                    No submissions matching your filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Improved Pagination Footer (Responsive Stack on Mobile) */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50/60 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-500 font-medium text-center sm:text-left">
            Showing <span className="text-slate-900 font-bold">{data.length > 0 ? (currentPage - 1) * recordsPerPage + 1 : 0}</span> to <span className="text-slate-900 font-bold">{Math.min(currentPage * recordsPerPage, totalRecords)}</span> of <span className="text-slate-900 font-bold">{totalRecords}</span> results
          </p>
          
          <div className="flex items-center gap-2">
            <button
              disabled={currentPage === 1}
              onClick={(e) => { e.stopPropagation(); setCurrentPage(prev => Math.max(1, prev - 1)); }}
              className="p-2.5 border border-slate-200 rounded-xl bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition-all shadow-sm cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <FaChevronLeft className="text-xs" />
            </button>
            
            <div className="flex items-center gap-1">
               <span className="px-3.5 py-1.5 bg-orange-600 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm shadow-orange-200">
                {currentPage}
               </span>
               <span className="text-slate-400 px-1 text-xs sm:text-sm font-medium">of</span>
               <span className="px-3.5 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs sm:text-sm font-bold">
                {Math.max(nPages, 1)}
               </span>
            </div>

            <button
              disabled={currentPage >= nPages}
              onClick={(e) => { e.stopPropagation(); setCurrentPage(prev => prev + 1); }}
              className="p-2.5 border border-slate-200 rounded-xl bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition-all shadow-sm cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <FaChevronRight className="text-xs" />
            </button>
          </div>
        </div>
      </div>

      {/* 1. Full Submission Detail Modal */}
      {selectedSubmission && (
        <SubmissionModal 
          data={selectedSubmission} 
          onClose={() => setSelectedSubmission(null)}
          isAdmin={isAdmin}
          canUpdateFollowUp={canUpdateFollowUp}
          canConfirmFormalMembership={canViewAllSubmissions}
          isTeamMember={isTeamMember}
          onToggleFollowed={handleToggleFollowed}
          onDelete={(sub) => setDeleteModalSubmission(sub)}
        />
      )}

      {/* 2. Admin Delete Confirmation Modal */}
      {deleteModalSubmission && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center text-xl mx-auto mb-4">
              <FaTrashCan />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-lg font-bold text-slate-900">Delete Guest Submission?</h3>
              <p className="text-xs text-slate-500">
                Are you sure you want to permanently delete the submission for <strong>{deleteModalSubmission.fullName}</strong> (<span className="font-mono">{deleteModalSubmission.email}</span>)?
              </p>
              <p className="text-xs text-red-600 font-medium pt-1">
                This record will be permanently erased from the follow-up CRM.
              </p>
            </div>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteModalSubmission(null)}
                className="w-1/2 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-all cursor-pointer min-h-[42px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmission}
                disabled={Boolean(deletingId)}
                className="w-1/2 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-red-600/20 disabled:opacity-50 cursor-pointer min-h-[42px]"
              >
                {deletingId ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default Submissions;