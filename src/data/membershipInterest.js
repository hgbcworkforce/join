export const membershipInterestOptions = [
  { value: "interested", label: "Yes, please contact me" },
  { value: "more_info", label: "I'd like more information first" },
  { value: "not_now", label: "Not at this time" },
];

export const getMembershipInterestLabel = (interest) =>
  membershipInterestOptions.find((option) => option.value === interest)?.label ||
  "No response";
