import cv2
from ultralytics import YOLO


def main():
    model = YOLO("yolo26n.pt")

    camera = cv2.VideoCapture(0)

    if not camera.isOpened():
        print("ERROR: Could not open the camera.")
        return

    print("YOLO tracking + occupancy counting started.")
    print("Press 'q' to quit.")

    while True:
        success, frame = camera.read()

        if not success:
            print("ERROR: Could not read frame from camera.")
            break

        results = model.track(
            source=frame,
            persist=True,
            tracker="bytetrack.yaml",
            conf=0.40,
            verbose=False
        )

        result = results[0]

        # Start with zero detected people.
        people_count = 0

        # Check whether tracking IDs are available.
        if result.boxes is not None and result.boxes.id is not None:

            # Get detected class IDs.
            class_ids = result.boxes.cls.int().cpu().tolist()

            # Get tracking IDs.
            track_ids = result.boxes.id.int().cpu().tolist()

            # Count only objects whose class is "person".
            for class_id, track_id in zip(class_ids, track_ids):

                class_name = model.names[class_id]

                if class_name == "person":
                    people_count += 1

        # Draw detection/tracking boxes.
        annotated_frame = result.plot()

        # Display occupancy count on screen.
        cv2.putText(
            annotated_frame,
            f"Occupancy: {people_count}",
            (20, 40),
            cv2.FONT_HERSHEY_SIMPLEX,
            1,
            (0, 255, 0),
            2
        )

        cv2.imshow(
            "Smart Indoor Automation - Occupancy",
            annotated_frame
        )

        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

    camera.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()