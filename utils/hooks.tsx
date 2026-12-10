"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { inviteCandidate, isLoggedIn } from "./fetchers";
import { Locale, TimeSlots, User } from "./types";
import { Dictionary, logoutAndRedirect, updateSearchParams } from "./helpers";
import dayjs from "dayjs";
import { revalidateMainPathAction } from "./actions";

// Check for token every minute and redirect if it's expired
export const useTokenCheck = (
  locale: Locale,
  id: string,
  dict: Dictionary["tokenExpiry"]
) => {
  const router = useRouter();

  useEffect(() => {
    const checkToken = async () => {
      let isAuthorized;

      try {
        isAuthorized = await isLoggedIn(id);

        if (!isAuthorized) {
          toast(dict.expiredMessage, { icon: "ℹ️" });
          router.push(`/${locale}/${id}/login`);
          router.refresh();
        }
      } catch (e) {
        toast.error(dict.expiredError);
      }
    };

    // Initial check
    checkToken();

    // Set interval to check token every minute
    const interval = setInterval(checkToken, 60000);

    // Cleanup interval on component unmount
    return () => clearInterval(interval);
  }, [router, id, locale, dict.expiredMessage, dict.expiredError]);
};

//
// Log user out after 5 minutes of inactivity
//
export const useAutoLogout = (
  locale: Locale,
  id: string,
  dict: Dictionary["tokenExpiry"]
) => {
  const router = useRouter();
  const FIVE_MINUTES = 5 * 60 * 1000;
  const { resetToastCounter, toastCounterIdRef, decrToastCounter } =
    useInactivityToast(FIVE_MINUTES, dict);

  // Log user out after 5 minutes of inactivity
  useEffect(() => {
    const events = ["mousemove", "keydown", "click", "scroll"];

    async function logoutUser() {
      try {
        await logoutAndRedirect(id, locale, router);
      } finally {
        toast.dismiss(toastCounterIdRef.current);
        toast(dict.inactivity, {
          icon: "ℹ️",
          duration: 10000,
        });
      }
    }

    // Initial start of timeout and interval.
    let timeout = setTimeout(logoutUser, FIVE_MINUTES);
    const counterInterval = setInterval(decrToastCounter, 1000);

    function resetTimeout() {
      clearTimeout(timeout);
      timeout = setTimeout(logoutUser, FIVE_MINUTES);
    }

    function eventHandler() {
      resetTimeout();
      resetToastCounter();
    }
    // Set resetting event listeners
    events.forEach((event) => window.addEventListener(event, eventHandler));

    return () => {
      events.forEach((event) =>
        window.removeEventListener(event, eventHandler)
      );
      clearTimeout(timeout);
      clearInterval(counterInterval);
    };
  }, [FIVE_MINUTES, decrToastCounter, dict.inactivity, id, locale, resetToastCounter, router, toastCounterIdRef]);

  return null;
};

function useInactivityToast(
  initialMsLeft: number,
  dict: Dictionary["tokenExpiry"]
) {
  const initialSecondsLeft = initialMsLeft / 1000;
  const [counter, setCounter] = useState(initialSecondsLeft);
  const toastCounterIdRef = useRef("remainingTime");
  const isToastShownRef = useRef(false);

  const decrToastCounter = useCallback(() => {
    setCounter((secondsLeft) => secondsLeft - 1);
  }, []);

  const resetToastCounter = useCallback(() => {
    setCounter((prev) =>
      prev === initialSecondsLeft ? prev : initialSecondsLeft
    );
    if (isToastShownRef.current) {
      isToastShownRef.current = false;
      toast.dismiss(toastCounterIdRef.current);
    }
  }, [initialSecondsLeft]);

  // Display inactivity message
  useEffect(() => {
    const messageDiv = (
      <div style={{ background: "#E7E248", padding: "1rem 3rem" }}>
        {dict.inactivityCounter} <b>{counter}</b>s
      </div>
    );
    // Display inactivity message
    if (counter < 11 && counter > 0) {
      isToastShownRef.current = true;
      toast.custom(messageDiv, {
        id: toastCounterIdRef.current,
        duration: 90000,
        icon: "ℹ️",
      });
    }

    // on inactivity timeout restart -> restart secondsLeft
    if ((counter === initialSecondsLeft || counter <= 0) && isToastShownRef.current) {
      isToastShownRef.current = false;
      toast.dismiss(toastCounterIdRef.current);
    }
  }, [counter, dict.inactivityCounter, initialSecondsLeft]);

  return { toastCounterIdRef, decrToastCounter, resetToastCounter };
}

export function useDialog(name: string) {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Optimistic local state: the URL is the source of truth, but router.push
  // needs a server round-trip on dynamic pages, so the dialog would otherwise
  // not react until the RSC response arrives.
  const urlIsOpen = searchParams?.get("modal") === name;
  const [isOpen, setIsOpenInternal] = useState(urlIsOpen);

  // Sync with the URL (Back/Forward buttons, direct links) by adjusting state
  // during render when the URL changes: https://react.dev/reference/react/useState#storing-information-from-previous-renders
  const [prevUrlIsOpen, setPrevUrlIsOpen] = useState(urlIsOpen);
  if (prevUrlIsOpen !== urlIsOpen) {
    setPrevUrlIsOpen(urlIsOpen);
    setIsOpenInternal(urlIsOpen);
  }

  function setIsOpen(value: boolean) {
    if (value) {
      updateSearchParams("modal", name, searchParams, router);
    } else {
      updateSearchParams("modal", null, searchParams, router);
    }
    setIsOpenInternal(value);
  }

  return { isOpen, setIsOpen };
}

export function useSteps<T extends readonly string[]>(steps: T) {
  const [currentStepName, setCurrentStepName] = useState<T[number]>(steps[0]);

  function incrStep() {
    const index = steps.indexOf(currentStepName);
    const nextStep = steps[index + 1];
    if (nextStep) {
      setCurrentStepName(nextStep);
    }
  }

  function decrStep() {
    const index = steps.indexOf(currentStepName);
    const prevStep = steps[index - 1];
    if (prevStep) {
      setCurrentStepName(prevStep);
    }
  }

  const currentStepTitle: `${T[number]}StepTitle` = `${currentStepName}StepTitle`;

  return {
    currentStepName,
    currentStepTitle,
    incrStep,
    decrStep,
  };
}

export const useInviteForm = ({
  user,
  locale,
  id,
  dict,
}: {
  user: User;
  dict: Dictionary["toastMessages"];
  locale: Locale;
  id: string;
}) => {
  const [isInterviewOnline, setIsInterviewOnline] = useState(true);
  const [interviewLocation, setInterviewLocation] = useState(
    user.address
      ? `${user.address?.street}, ${user.address?.city}, ${user.address?.country}`
      : ""
  );
  const [interviewLink, setInterviewLink] = useState("");
  const [availabilitySlots, setAvailabilitySlots] = useState<TimeSlots>([]);
  const [interviewDuration, setInterviewDuration] = useState(30);
  const [invitePending, setInvitePending] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [isNewTimeSlotSet, setIsNewTimeSlotSet] = useState(false);
  const [calendarUrl, setCalendarUrl] = useState(user.calendarUrl || "");

  const stepsObject: {
    location: boolean | undefined;
    availability: boolean | undefined;
    success: boolean;
  } = {
    location: user.isInterviewLocationInputVisible,
    availability: user.calendarUrl
      ? false
      : user.isInterviewAvailabilityInputVisible,
    success: true,
  };

  const steps = Object.entries(stepsObject)
    .filter(([, value]) => value)
    .map(([key, _]) => key as keyof typeof stepsObject);

  const stepTitles = steps.map((step) => `${step}StepTitle` as const);

  const showNoForm = !stepsObject.location && !stepsObject.availability;

  function resetInviteData() {
    setSuccessMessage("");
    setAvailabilitySlots([]);
    setInterviewDuration(30);
    setIsInterviewOnline(true);
    setInterviewLocation(
      user.address
        ? `${user.address?.street}, ${user.address?.city}, ${user.address?.country}`
        : ""
    );
    setInterviewLink("");
  }

  function getFormValues() {
    return {
      interviewDuration,
      channel: isInterviewOnline ? "online" : ("onsite" as "online" | "onsite"),
      address: interviewLocation,
      url: interviewLink,
      calendarUrl,
      availabilitySlots: availabilitySlots.map((slot) => ({
        ...slot,
        date: dayjs(slot.date).format("YYYY-MM-DD"),
      })),
    };
  }

  const onSubmit = async ({
    setIsOpen,
    incrStep,
    formValues,
  }: {
    setIsOpen: (value: boolean) => void;
    incrStep: () => void;
    formValues?: Parameters<typeof inviteCandidate>[2];
  }) => {
    setInvitePending(true);

    try {
      const response = await inviteCandidate(locale, id, formValues);

      revalidateMainPathAction({ locale, id });

      setSuccessMessage(typeof response === "string" ? response : "");

      if (showNoForm) {
        setIsOpen(true);
      } else {
        incrStep();
      }
    } catch (e) {
      toast.error(dict["somethingWrong"]);
    } finally {
      setInvitePending(false);
    }
  };

  return {
    steps,
    stepTitles,
    isInterviewOnline,
    setIsInterviewOnline,
    interviewLocation,
    setInterviewLocation,
    interviewLink,
    setInterviewLink,
    availabilitySlots,
    setAvailabilitySlots,
    interviewDuration,
    setInterviewDuration,
    invitePending,
    successMessage,
    showNoForm,
    resetInviteData,
    getFormValues,
    onSubmit,
    isNewTimeSlotSet,
    setIsNewTimeSlotSet,
    calendarUrl,
    setCalendarUrl,
  };
};
