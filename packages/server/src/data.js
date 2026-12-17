// data.js - the school's information. Edit this file to change names, times and the starting timetable.
const SCHOOL = {
  name: "Zainab Memorial Academy",
  motto: "For Brighter Future",
  address: "Along Mani Road, behind NYSC Camp, Katsina",
  phone: "",   // add later
  email: "",   // add later
  color: "#954f43"
};

const CLASSES = ["JS1A","JS1B","JS2A","JS2B","JS3A","JS3B","SS1","SS2","SS3"];

// Time slots from the pink master sheet. A third value means it is a break row, not a lesson.
const SLOTS = {
  mt: [["08:15","08:50"],["08:50","09:25"],["09:25","10:00"],["10:00","10:40","Breakfast"],
       ["10:40","11:15"],["11:15","11:50"],["11:50","12:25"],["12:25","13:00"],["13:00","","Short break"]],
  fri: [["08:10","08:45"],["08:45","09:20"],["09:20","09:55"],["09:55","10:30","Break"],
        ["10:30","11:00"],["11:00","11:30"],["11:30","12:00"]]
};
