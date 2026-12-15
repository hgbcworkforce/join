import { Parser } from "json2csv";
import { z } from "zod";
import { USER_ROLE } from "../../../shared/userRoles.js";
import { supabase } from "../config/supabase.js";

const optionalText = z.string().trim().nullish();
const dateOfBirthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth is required.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Date of birth must be a valid date.");
const submissionDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Submission dates must use YYYY-MM-DD format.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Submission dates must be valid calendar dates.");
const submissionDateFiltersSchema = z.object({
  dateFrom: submissionDateSchema.optional(),
  dateTo: submissionDateSchema.optional(),
});
const lagosUtcOffsetMs = 60 * 60 * 1000;

const getLagosDayStart = (date) => {
  const midnightUtc = new Date(`${date}T00:00:00.000Z`);
  return new Date(midnightUtc.getTime() - lagosUtcOffsetMs).toISOString();
};

const getNextDate = (date) => {
  const nextDate = new Date(`${date}T00:00:00.000Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return nextDate.toISOString().slice(0, 10);
};

const parseSubmissionFilters = (query) => {
  const parsedDates = submissionDateFiltersSchema.safeParse({
    dateFrom: query.dateFrom || undefined,
    dateTo: query.dateTo || undefined,
  });
  if (!parsedDates.success) {
    return { error: parsedDates.error.issues[0].message };
  }

  const { dateFrom, dateTo } = parsedDates.data;
  if (dateFrom && dateTo && dateFrom > dateTo) {
    return { error: "dateFrom must be on or before dateTo." };
  }

  return {
    error: null,
    filters: {
      search: query.search?.trim() || "",
      status: query.status?.trim() || "",
      followUpStatus: query.followUpStatus?.trim() || "",
      dateFrom,
      dateTo,
    },
  };
};

const applySubmissionFilters = (query, filters) => {
  let filteredQuery = query;

  if (filters.search) {
    filteredQuery = filteredQuery.or(
      `full_name.ilike.%${filters.search}%,email.ilike.%${filters.search}%,phone_number.ilike.%${filters.search}%`
    );
  }
  if (filters.status) {
    filteredQuery = filteredQuery.eq("status", filters.status.toLowerCase());
  }
  if (filters.followUpStatus) {
    filteredQuery = filteredQuery.eq("follow_up_status", filters.followUpStatus.toLowerCase());
  }
  if (filters.dateFrom) {
    filteredQuery = filteredQuery.gte("created_at", getLagosDayStart(filters.dateFrom));
  }
  if (filters.dateTo) {
    filteredQuery = filteredQuery.lt("created_at", getLagosDayStart(getNextDate(filters.dateTo)));
  }

  return filteredQuery;
};

const createFirstTimerSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required."),
  gender: z.enum(["male", "female"], {
    required_error: "Gender is required.",
  }),
  dateOfBirth: dateOfBirthSchema,
  phoneNumber: z.string().trim().min(7, "Phone number is too short."),
  email: z.string().trim().email("Invalid email address."),
  residenceAddress: z.string().trim().min(1, "Residence address is required."),
  status: z.enum(["student", "professional", "other"], {
    required_error: "Status is required.",
  }),
  studentLevel: optionalText,
  studentFaculty: optionalText,
  studentDepartment: optionalText,
  studentInstitution: optionalText,
  professionalOrganization: optionalText,
  professionalOccupation: optionalText,
  otherStatus: optionalText,
  howDidYouHear: z.string().trim().min(1, "Please let us know how you heard about us."),
  membershipInterest: z.enum(["interested", "more_info", "not_now", ""]).nullish(),
  experienceToday: optionalText,
  bestContactTime: optionalText,
  preferredContactMethod: optionalText,
  prayerRequests: optionalText,
}).superRefine((data, ctx) => {
  if (data.status === "student") {
    for (const [field, label] of [
      ["studentInstitution", "Institution"],
      ["studentFaculty", "Faculty"],
      ["studentDepartment", "Department"],
      ["studentLevel", "Level"],
    ]) {
      if (!data[field]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: `${label} is required.`,
        });
      }
    }
  }

  if (data.status === "professional" && !data.professionalOccupation) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["professionalOccupation"],
      message: "Occupation is required.",
    });
  }

  if (data.status === "other" && !data.otherStatus) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["otherStatus"],
      message: "Please specify your status.",
    });
  }
});

const createFollowUpNoteSchema = z.object({
  note: z.string().trim().min(1, "A follow-up note is required.").max(2000, "Follow-up notes must be 2000 characters or fewer."),
  contactMethod: z.enum(["phone", "whatsapp", "in_person", "email"]),
  outcome: z.enum(["reached", "no_answer", "message_left", "callback_requested", "not_interested", "other"]),
}).strict();
const updateFirstTimerSchema = z.object({
  followUpStatus: z.enum(["pending", "contacted", "integrated", "closed", "followed"]).optional(),
  followUpInteraction: createFollowUpNoteSchema.optional(),
  assignedTo: z.string().uuid().nullable().optional(),
}).strict();
const engagementEventSchema = z.object({
  eventType: z.enum(["return_visit", "connected_with_team", "formal_member"]),
  occurredAt: z.string().datetime({ offset: true }),
}).strict();
const engagementEventSelect = "id, event_type, occurred_at, recorded_at, recorded_by, actor:users!guest_engagement_events_recorded_by_fkey(id, full_name)";

const mapFollowUpNote = (row, fallbackAuthor = null) => ({
  id: row.id,
  note: row.note,
  contactMethod: row.contact_method,
  outcome: row.outcome ?? null,
  createdAt: row.created_at,
  author: row.user
    ? { id: row.user.id, fullName: row.user.full_name }
    : fallbackAuthor
      ? { id: fallbackAuthor.id, fullName: fallbackAuthor.name }
      : null,
});

const mapEngagementEvent = (row, fallbackActor = null) => ({
  id: row.id,
  eventType: row.event_type,
  occurredAt: row.occurred_at,
  recordedAt: row.recorded_at,
  recordedBy: row.actor
    ? { id: row.actor.id, fullName: row.actor.full_name }
    : fallbackActor
      ? { id: fallbackActor.id, fullName: fallbackActor.name }
      : null,
});

// Helper function to map database snake_case row to frontend camelCase
const mapToCamelCase = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    gender: row.gender,
    dateOfBirth: row.date_of_birth,
    phoneNumber: row.phone_number,
    email: row.email,
    residenceAddress: row.residence_address,
    status: row.status,
    studentInstitution: row.student_institution,
    studentFaculty: row.student_faculty,
    studentDepartment: row.student_department,
    studentLevel: row.student_level,
    professionalOrganization: row.professional_organization,
    professionalOccupation: row.professional_occupation,
    otherStatus: row.other_status,
    howDidYouHear: row.how_did_you_hear,
    membershipInterest: row.membership_interest,
    experienceToday: row.experience_today,
    bestContactTime: row.best_contact_time,
    preferredContactMethod: row.preferred_contact_method,
    prayerRequests: row.prayer_requests,
    followUpStatus: row.follow_up_status || "pending",
    assignedTo: row.assigned_to,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(Array.isArray(row.follow_up_notes) && {
      followUpNotes: row.follow_up_notes
        .map((note) => mapFollowUpNote(note))
        .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)),
    }),
  };
};

// Helper function to map frontend camelCase to database snake_case
const mapToSnakeCase = (data) => {
  return {
    full_name: data.fullName,
    gender: data.gender,
    date_of_birth: data.dateOfBirth ? new Date(data.dateOfBirth).toISOString().split("T")[0] : null,
    phone_number: data.phoneNumber,
    email: data.email,
    residence_address: data.residenceAddress,
    status: data.status,
    student_institution: data.studentInstitution || null,
    student_faculty: data.studentFaculty || null,
    student_department: data.studentDepartment || null,
    student_level: data.studentLevel || null,
    professional_organization: data.professionalOrganization || null,
    professional_occupation: data.professionalOccupation || null,
    other_status: data.otherStatus || null,
    how_did_you_hear: data.howDidYouHear || null,
    membership_interest: data.membershipInterest || null,
    experience_today: data.experienceToday || null,
    best_contact_time: data.bestContactTime || null,
    preferred_contact_method: data.preferredContactMethod || null,
    prayer_requests: data.prayerRequests || null,
    follow_up_status: "pending",
  };
};

/**
 * Public Endpoint: Create a First Timer Submission
 */
export const createFirstTimer = async (req, res, next) => {
  try {
    const validation = createFirstTimerSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: validation.error.issues[0].message,
      });
    }

    const payload = validation.data;
    const dbPayload = mapToSnakeCase(payload);

    const { data, error } = await supabase
      .from("first_timers")
      .insert([dbPayload])
      .select()
      .single();

    if (error) {
      throw error;
    }

    return res.status(201).json({
      success: true,
      message: "First timer information submitted successfully.",
      data: mapToCamelCase(data),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Protected Endpoint: Get all submissions with pagination, search, and filtering
 */
export const getFirstTimers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 10));
    const { filters, error: filterError } = parseSubmissionFilters(req.query);
    if (filterError) {
      return res.status(400).json({ success: false, message: filterError });
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from("first_timers")
      .select("*", { count: "exact" });

    if (req.user.role === USER_ROLE.TEAM_MEMBER) {
      query = query.eq("assigned_to", req.user.id);
    }

    query = applySubmissionFilters(query, filters);

    // Order by latest first and apply pagination range
    query = query.order("created_at", { ascending: false }).range(from, to);

    const { data, count, error } = await query;

    if (error) {
      throw error;
    }

    const totalRecords = count || 0;
    const totalPages = Math.ceil(totalRecords / limit);

    // Set headers for clients expecting x-total-count
    res.setHeader("x-total-count", totalRecords);
    res.setHeader("Access-Control-Expose-Headers", "x-total-count");

    return res.status(200).json({
      success: true,
      data: (data || []).map(mapToCamelCase),
      pagination: {
        total: totalRecords,
        page,
        limit,
        totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Protected Endpoint: Get single First Timer details
 */
export const getFirstTimerById = async (req, res, next) => {
  try {
    const { id } = req.params;

    let query = supabase
      .from("first_timers")
      .select(`
        *,
        follow_up_notes (
          id,
          note,
          contact_method,
          outcome,
          created_at,
          user:users (id, full_name)
        )
      `)
      .eq("id", id);

    if (req.user.role === USER_ROLE.TEAM_MEMBER) {
      query = query.eq("assigned_to", req.user.id);
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "First timer record not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: mapToCamelCase(data),
    });
  } catch (error) {
    next(error);
  }
};

const getAccessibleFirstTimer = async (id, user) => {
  let query = supabase
    .from("first_timers")
    .select("id, created_at")
    .eq("id", id);

  if (user.role === USER_ROLE.TEAM_MEMBER) {
    query = query.eq("assigned_to", user.id);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
};

/**
 * Protected Endpoint: Retrieve the chronological interaction history for a submission
 */
export const getFollowUpNotes = async (req, res, next) => {
  try {
    const submission = await getAccessibleFirstTimer(req.params.id, req.user);
    if (!submission) {
      return res.status(404).json({
        success: false,
        message: "First timer record not found.",
      });
    }

    const { data, error } = await supabase
      .from("follow_up_notes")
      .select("id, note, contact_method, outcome, created_at, user:users (id, full_name)")
      .eq("first_timer_id", req.params.id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data: (data || []).map((note) => mapFollowUpNote(note)),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Protected Endpoint: Record a follow-up interaction for a submission
 */
export const createFollowUpNote = async (req, res, next) => {
  try {
    const validation = createFollowUpNoteSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: validation.error.issues[0].message,
      });
    }

    const submission = await getAccessibleFirstTimer(req.params.id, req.user);
    if (!submission) {
      return res.status(404).json({
        success: false,
        message: "First timer record not found.",
      });
    }

    const { note, contactMethod, outcome } = validation.data;
    const { data, error } = await supabase
      .from("follow_up_notes")
      .insert([{
        first_timer_id: req.params.id,
        user_id: req.user.id,
        note,
        contact_method: contactMethod,
        outcome,
      }])
      .select("id, note, contact_method, outcome, created_at")
      .single();

    if (error) throw error;

    return res.status(201).json({
      success: true,
      message: "Follow-up interaction recorded successfully.",
      data: mapFollowUpNote(data, req.user),
    });
  } catch (error) {
    next(error);
  }
};

export const getEngagementEvents = async (req, res, next) => {
  try {
    const submission = await getAccessibleFirstTimer(req.params.id, req.user);
    if (!submission) {
      return res.status(404).json({
        success: false,
        message: "First timer record not found.",
      });
    }

    const { data, error } = await supabase
      .from("guest_engagement_events")
      .select(engagementEventSelect)
      .eq("first_timer_id", req.params.id)
      .order("occurred_at", { ascending: true })
      .order("recorded_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data: (data || []).map((event) => mapEngagementEvent(event)),
    });
  } catch (error) {
    next(error);
  }
};

export const createEngagementEvent = async (req, res, next) => {
  try {
    const validation = engagementEventSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: validation.error.issues[0].message,
      });
    }

    const submission = await getAccessibleFirstTimer(req.params.id, req.user);
    if (!submission) {
      return res.status(404).json({
        success: false,
        message: "First timer record not found.",
      });
    }

    if (
      validation.data.eventType === "formal_member" &&
      req.user.role === USER_ROLE.TEAM_MEMBER
    ) {
      return res.status(403).json({
        success: false,
        message: "Only pastors and administrators can confirm formal membership.",
      });
    }

    const occurredAt = new Date(validation.data.occurredAt);
    if (occurredAt.getTime() <= new Date(submission.created_at).getTime()) {
      return res.status(400).json({
        success: false,
        message: "Engagement events must occur after the submission.",
      });
    }
    if (occurredAt.getTime() > Date.now()) {
      return res.status(400).json({
        success: false,
        message: "Engagement events cannot be dated in the future.",
      });
    }

    const { data, error } = await supabase
      .from("guest_engagement_events")
      .insert([{
        first_timer_id: req.params.id,
        event_type: validation.data.eventType,
        occurred_at: occurredAt.toISOString(),
        recorded_by: req.user.id,
      }])
      .select(engagementEventSelect)
      .single();

    if (error) throw error;

    return res.status(201).json({
      success: true,
      message: "Engagement event recorded successfully.",
      data: mapEngagementEvent(data, req.user),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Protected Endpoint: Update status or details of a First Timer
 */
export const updateFirstTimer = async (req, res, next) => {
  try {
    const { id } = req.params;
    const validated = updateFirstTimerSchema.safeParse(req.body);

    if (!validated.success) {
      return res.status(400).json({
        success: false,
        message: validated.error.errors[0].message,
      });
    }

    const { followUpStatus, followUpInteraction, assignedTo } = validated.data;
    if (followUpStatus === undefined && assignedTo === undefined) {
      return res.status(400).json({
        success: false,
        message: "At least one supported submission field must be provided.",
      });
    }

    if (req.user.role === USER_ROLE.TEAM_MEMBER && assignedTo !== undefined) {
      return res.status(403).json({
        success: false,
        message: "Team members cannot change submission assignments.",
      });
    }

    if (req.user.role === USER_ROLE.TEAM_MEMBER && followUpStatus === undefined) {
      return res.status(400).json({
        success: false,
        message: "A follow-up status is required.",
      });
    }

    const isTeamMember = req.user.role === USER_ROLE.TEAM_MEMBER;
    const isMarkingFollowed = ["contacted", "followed", "integrated"].includes(followUpStatus);
    if (isTeamMember && isMarkingFollowed && !followUpInteraction) {
      return res.status(400).json({
        success: false,
        message: "Interaction details are required when marking a submission as followed.",
      });
    }
    if (followUpInteraction && (!isTeamMember || !isMarkingFollowed)) {
      return res.status(400).json({
        success: false,
        message: "Interaction details can only accompany a team member follow-up status update.",
      });
    }

    if (assignedTo) {
      const { data: assignee, error: assigneeError } = await supabase
        .from("users")
        .select("id, role, is_active")
        .eq("id", assignedTo)
        .maybeSingle();

      if (assigneeError) {
        throw assigneeError;
      }

      if (!assignee || assignee.role !== USER_ROLE.TEAM_MEMBER || assignee.is_active !== true) {
        return res.status(400).json({
          success: false,
          message: "Submissions can only be assigned to active team members.",
        });
      }
    }

    if (isTeamMember && isMarkingFollowed) {
      const { data: result, error } = await supabase.rpc(
        "mark_first_timer_followed_with_interaction",
        {
          p_first_timer_id: id,
          p_user_id: req.user.id,
          p_follow_up_status: followUpStatus === "followed" ? "contacted" : followUpStatus,
          p_note: followUpInteraction.note,
          p_contact_method: followUpInteraction.contactMethod,
          p_outcome: followUpInteraction.outcome,
        }
      );

      if (error) throw error;
      if (!result) {
        return res.status(404).json({
          success: false,
          message: "First timer record not found.",
        });
      }
      if (!result.submission || !result.interaction) {
        throw new Error("Follow-up interaction could not be saved.");
      }

      return res.status(200).json({
        success: true,
        message: "Follow-up interaction recorded and status updated successfully.",
        data: mapToCamelCase(result.submission),
        interaction: mapFollowUpNote(result.interaction, req.user),
      });
    }

    const updates = {};
    if (followUpStatus) {
      updates.follow_up_status = followUpStatus === "followed" ? "contacted" : followUpStatus;
    }
    if (assignedTo !== undefined) updates.assigned_to = assignedTo;

    updates.updated_at = new Date().toISOString();

    let query = supabase
      .from("first_timers")
      .update(updates)
      .eq("id", id);

    if (req.user.role === USER_ROLE.TEAM_MEMBER) {
      query = query.eq("assigned_to", req.user.id);
    }

    const { data, error } = await query.select().maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "First timer record not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "First timer submission updated successfully.",
      data: mapToCamelCase(data),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Protected Endpoint: Delete a First Timer submission (Admin only)
 */
export const deleteFirstTimer = async (req, res, next) => {
  try {
    const { id } = req.params;

    const { data: deleted, error } = await supabase
      .from("first_timers")
      .delete()
      .eq("id", id)
      .select("id, full_name")
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Submission not found or already deleted.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Submission for "${deleted.full_name}" was deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Protected Endpoint: Export all submissions as CSV
 */
export const exportCSV = async (req, res, next) => {
  try {
    const { filters, error: filterError } = parseSubmissionFilters(req.query);
    if (filterError) {
      return res.status(400).json({ success: false, message: filterError });
    }

    let query = supabase
      .from("first_timers")
      .select("*")
      .order("created_at", { ascending: false });
    query = applySubmissionFilters(query, filters);

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    const fields = [
      { label: "ID", value: "id" },
      { label: "Full Name", value: "full_name" },
      { label: "Gender", value: "gender" },
      { label: "Date of Birth", value: "date_of_birth" },
      { label: "Phone Number", value: "phone_number" },
      { label: "Email", value: "email" },
      { label: "Residence Address", value: "residence_address" },
      { label: "Status", value: "status" },
      { label: "Institution", value: "student_institution" },
      { label: "Faculty", value: "student_faculty" },
      { label: "Department", value: "student_department" },
      { label: "Level", value: "student_level" },
      { label: "Organization", value: "professional_organization" },
      { label: "Occupation", value: "professional_occupation" },
      { label: "Other Status", value: "other_status" },
      { label: "How Did You Hear", value: "how_did_you_hear" },
      { label: "Membership Interest", value: "membership_interest" },
      { label: "Experience Today", value: "experience_today" },
      { label: "Best Contact Time", value: "best_contact_time" },
      { label: "Preferred Contact Method", value: "preferred_contact_method" },
      { label: "Prayer Requests", value: "prayer_requests" },
      { label: "Follow-up Status", value: "follow_up_status" },
      { label: "Submission Date", value: "created_at" },
    ];

    const json2csvParser = new Parser({ fields });
    const csv = json2csvParser.parse(data || []);

    const filename = `hgbc_first_timers_${new Date().toISOString().split("T")[0]}.csv`;

    res.header("Content-Type", "text/csv");
    res.attachment(filename);
    return res.send(csv);
  } catch (error) {
    next(error);
  }
};
