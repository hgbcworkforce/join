import { getMembershipInterestLabel } from "../data/membershipInterest";

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "Africa/Lagos",
  }).format(date);
};

const getOccupationSummary = (submission) => (
  submission.studentFaculty ||
  submission.professionalOrganization ||
  submission.professionalOccupation ||
  submission.otherStatus ||
  ""
);

export const submissionPdfColumnGroups = [
  {
    label: "Guest details",
    columns: [
      { key: "fullName", label: "Guest name", defaultSelected: true, value: (row) => row.fullName },
      { key: "gender", label: "Gender", defaultSelected: true, value: (row) => row.gender },
      { key: "dateOfBirth", label: "Date of birth", value: (row) => row.dateOfBirth },
      { key: "phoneNumber", label: "Phone number", value: (row) => row.phoneNumber },
      { key: "email", label: "Email", value: (row) => row.email },
      { key: "residenceAddress", label: "Residence address", value: (row) => row.residenceAddress },
    ],
  },
  {
    label: "Education and occupation",
    columns: [
      { key: "status", label: "Category", defaultSelected: true, value: (row) => row.status },
      { key: "occupationSummary", label: "Occupation / field", defaultSelected: true, value: getOccupationSummary },
      { key: "studentInstitution", label: "Institution", value: (row) => row.studentInstitution },
      { key: "studentFaculty", label: "Faculty", value: (row) => row.studentFaculty },
      { key: "studentDepartment", label: "Department", value: (row) => row.studentDepartment },
      { key: "studentLevel", label: "Level", value: (row) => row.studentLevel },
      { key: "professionalOrganization", label: "Organization", value: (row) => row.professionalOrganization },
      { key: "professionalOccupation", label: "Professional occupation", value: (row) => row.professionalOccupation },
      { key: "otherStatus", label: "Other status", value: (row) => row.otherStatus },
    ],
  },
  {
    label: "Submission details",
    columns: [
      { key: "membershipInterest", label: "Membership interest", defaultSelected: true, value: (row) => getMembershipInterestLabel(row.membershipInterest) },
      { key: "howDidYouHear", label: "Discovery source", value: (row) => row.howDidYouHear },
      { key: "experienceToday", label: "Experience today", value: (row) => row.experienceToday },
      { key: "bestContactTime", label: "Best contact time", value: (row) => row.bestContactTime },
      { key: "preferredContactMethod", label: "Preferred contact method", value: (row) => row.preferredContactMethod },
      { key: "prayerRequests", label: "Prayer requests", value: (row) => row.prayerRequests },
      { key: "createdAt", label: "Submission date", value: (row) => formatDate(row.createdAt) },
    ],
  },
  {
    label: "Follow-up",
    columns: [
      { key: "followUpStatus", label: "Follow-up status", defaultSelected: true, value: (row) => row.followUpStatus },
      {
        key: "assignedTo",
        label: "Assigned to",
        defaultSelected: true,
        value: (row, members) => (
          members.find((member) => member.id === row.assignedTo)?.fullName ||
          row.assignedTo ||
          "Unassigned"
        ),
      },
      { key: "updatedAt", label: "Last updated", value: (row) => formatDate(row.updatedAt) },
    ],
  },
];

export const defaultSubmissionPdfColumnKeys = submissionPdfColumnGroups
  .flatMap(({ columns }) => columns)
  .filter(({ defaultSelected }) => defaultSelected)
  .map(({ key }) => key);
