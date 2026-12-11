require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const { logActivity } = require("../src/services/logService");
const { createNotification } = require("../src/services/notificationService");
const ActivityLog = require("../src/models/ActivityLog");
const Notification = require("../src/models/Notification");

(async () => {
  await connectDB();

  // Made-up IDs, just for this test
  const fakeUser = new mongoose.Types.ObjectId();
  const fakeShare = new mongoose.Types.ObjectId();

  await logActivity({ actorId: fakeUser, shareId: fakeShare, action: "TEST_ACTION" });
  await createNotification({ userId: fakeUser, shareId: fakeShare, type: "TEST", message: "Hello" });

  console.log("Logs found:", await ActivityLog.countDocuments({ shareId: fakeShare }));
  console.log("Notifications found:", await Notification.countDocuments({ shareId: fakeShare }));

  // Clean up the test data
  await ActivityLog.deleteMany({ shareId: fakeShare });
  await Notification.deleteMany({ shareId: fakeShare });
  await mongoose.disconnect();
})();