export const SCHOOL = {
  name: "Zainab Memorial Academy",
  motto: "For Brighter Future",
  address: "Along Mani Road, behind NYSC Camp, Katsina",
  phone: "",
  email: "",
  color: "#954f43"
};

export const CLASSES = ["JS1A","JS1B","JS2A","JS2B","JS3A","JS3B","SS1","SS2","SS3"];

export const SLOTS = {
  mt: [["08:15","08:50"],["08:50","09:25"],["09:25","10:00"],["10:00","10:40","Breakfast"],["10:40","11:15"],["11:15","11:50"],["11:50","12:25"],["12:25","13:00"],["13:00","","Short break"]],
  fri: [["08:10","08:45"],["08:45","09:20"],["09:20","09:55"],["09:55","10:30","Break"],["10:30","11:00"],["11:00","11:30"],["11:30","12:00"]]
};

export const SEED = {
  SS2: [
    ["BIO","BIO","ENG","MATHS","MATHS","CHEM / LIT","CHEM / LIT"],
    ["CIVIC","AGRIC / ECONS","AGRIC / ECONS","F.MATHS / GOVT","ISLAMIC","LIVESTOCK / FARMING","LIVESTOCK / FARMING"],
    ["PHY / HAUSA","ENG","CIVIC","MATHS","MATHS","COMPUTER","COMPUTER"],
    ["PHY / LIT","ISLAMIC","MATHS","BIO","BIO","EXTRA CURRICULUM","EXTRA CURRICULUM"],
    ["PHY / HAUSA","PHY / HAUSA","F.MATHS / LIBRARY","ENG","CHEM / ECONS","CHEM / ECONS"]
  ]
};

export const TEACHERS_SEED = [{name:"Demo Teacher", user:"teacher", pass:"teacher123", subjects:["MATHS"], classes:[], phone:"", email:""}];
