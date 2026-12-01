export type UpcomingEmployeeEvents = {
  today: string;
  events: Array<{
    employeeId: string;
    name: string;
    type: "birthday" | "work_anniversary";
    date: string;
  }>;
};
