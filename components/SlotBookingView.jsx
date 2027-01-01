"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import bkashLogo from "@/public/images/bkash-logo.webp";
import qrCodeImg from "@/public/images/qr-code.png";
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  Tag,
  User,
  Phone,
  FileText,
  ChevronRight,
  Sun,
  Sunset,
  Moon,
  Sunrise,
  QrCode,
  ArrowRight
} from "lucide-react";
import {
  calculateSlotPrice,
  isMaintenanceBlockedSlot,
  formatBengaliDate,
  convertToBengaliDigits,
  getDayType,
  TIME_SLOTS
} from "@/lib/pricing";

const ARENA_NAME = "Turf Station Jamalpur";

export default function SlotBookingView() {
  const router = useRouter();
  const { data: session } = useSession();

  const getTodayStr = () => {
    const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }));
    if (now.getHours() < 6) {
      now.setDate(now.getDate() - 1);
    }
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [arenaPricing, setArenaPricing] = useState(null);
  const [currentTimeStr, setCurrentTimeStr] = useState("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);

  // Form State inside Modal
  const [formData, setFormData] = useState({
    arenaName: ARENA_NAME,
    bookingDate: getTodayStr(),
    timeSlot: "",
    notes: "",
    paymentType: "advance",
    bookingForName: "",
    bookingForPhone: "",
    advanceAmount: 1,
    couponCode: "",
    cashAmount: "",
  });

  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [couponData, setCouponData] = useState(null);
  const [verifyingCoupon, setVerifyingCoupon] = useState(false);

  // Role permissions
  const role = session?.user?.role;
  const allowedCODRoles = ["SUPER_ADMIN", "GENERAL_ADMIN", "MANAGER", "SPECIAL_CUSTOMER", "VIEWER"];
  const canUseCOD = allowedCODRoles.includes(role);
  const canEnterCashAmount = ["SUPER_ADMIN", "GENERAL_ADMIN", "MANAGER", "VIEWER"].includes(role);
  const isStaff = role && role !== "REGULAR_CUSTOMER";
  const isGuest = !session;
  const MIN_ADVANCE = 1;

  // Track Bangladesh current time
  useEffect(() => {
    const updateTime = () => {
      const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }));
      let hours = now.getHours();
      const minutes = now.getMinutes();
      const ampm = hours >= 12 ? "pm" : "am";
      hours = hours % 12;
      hours = hours ? hours : 12;
      const minutesStr = minutes < 10 ? "0" + minutes : minutes;
      setCurrentTimeStr(`${hours}:${minutesStr} ${ampm}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  // Auto fill session user details
  useEffect(() => {
    if (session?.user) {
      setFormData((prev) => ({
        ...prev,
        bookingForName: prev.bookingForName || session.user.name || "",
        bookingForPhone: prev.bookingForPhone || session.user.phone || "",
      }));
    }
  }, [session]);

  // Fetch Pricing for Arena
  useEffect(() => {
    const fetchPricing = async () => {
      try {
        const res = await fetch(`/api/pricing?arena=${encodeURIComponent(ARENA_NAME)}`);
        const data = await res.json();
        if (res.ok) setArenaPricing(data);
      } catch (err) {
        console.error("Error fetching pricing:", err);
      }
    };
    fetchPricing();
  }, []);

  // Fetch Slots when Date changes
  const fetchSlots = async (date) => {
    setLoadingSlots(true);
    try {
      const res = await fetch(
        `/api/bookings/slots?arena=${encodeURIComponent(ARENA_NAME)}&date=${date}`
      );
      const data = await res.json();
      if (res.ok) {
        setSlots(data.slots || []);
      } else {
        setSlots([]);
      }
    } catch (err) {
      console.error("Error fetching slots:", err);
      setSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  };

  const clientIdRef = useRef(
    typeof window !== "undefined"
      ? Math.random().toString(36).substring(2) + Date.now().toString(36)
      : "client"
  );

  useEffect(() => {
    fetchSlots(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (selectedSlot) {
        navigator.sendBeacon(
          "/api/bookings/hold",
          JSON.stringify({
            arenaName: ARENA_NAME,
            date: selectedDate,
            slot: selectedSlot.slot,
            action: "release",
            clientId: clientIdRef.current,
          })
        );
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [selectedSlot, selectedDate]);

  // Price helper for a slot
  const getSlotPriceDetails = (slotTime, date = selectedDate) => {
    return calculateSlotPrice(slotTime, date, arenaPricing);
  };

  // Open modal when slot "বুক করুন" is clicked
  const handleOpenBookingModal = async (slotItem) => {
    if (slotItem.status !== "available" || isMaintenanceBlockedSlot(selectedDate, slotItem.slot)) {
      toast.error("স্লট বুকিং সাময়িকভাবে বন্ধ আছে।");
      return;
    }

    try {
      const res = await fetch("/api/bookings/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arenaName: ARENA_NAME,
          date: selectedDate,
          slot: slotItem.slot,
          action: "hold",
          clientId: clientIdRef.current,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "এই স্লটটি বর্তমানে অন্য একজন ব্যবহারকারী বুকিং প্রসেস করছেন।");
        fetchSlots(selectedDate);
        return;
      }

      setSelectedSlot(slotItem);
      setFormData((prev) => ({
        ...prev,
        bookingDate: selectedDate,
        timeSlot: slotItem.slot,
        paymentType: "advance",
        advanceAmount: MIN_ADVANCE,
      }));
      setCouponData(null);
      setErrors({});
      setIsModalOpen(true);
      fetchSlots(selectedDate);
    } catch (err) {
      console.error("Error setting hold:", err);
      toast.error("স্লট চেক করতে সমস্যা হয়েছে");
    }
  };

  const handleCloseModal = async () => {
    if (selectedSlot) {
      try {
        await fetch("/api/bookings/hold", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            arenaName: ARENA_NAME,
            date: selectedDate,
            slot: selectedSlot.slot,
            action: "release",
            clientId: clientIdRef.current,
          }),
        });
      } catch (err) {
        console.error("Error releasing hold:", err);
      }
    }
    setIsModalOpen(false);
    setSelectedSlot(null);
    fetchSlots(selectedDate);
  };

  // Form handlers
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const selectedSlotPriceInfo = selectedSlot
    ? getSlotPriceDetails(selectedSlot.slot, selectedDate)
    : { basePrice: 0, isWeekend: false, weekdayDiscountAmount: 0, finalPrice: 0 };

  const currentSlotPrice = selectedSlotPriceInfo.finalPrice;
  const slotBasePrice = selectedSlotPriceInfo.basePrice;
  const weekdayDiscountAmount = selectedSlotPriceInfo.weekdayDiscountAmount;
  const couponDiscountAmount = couponData?.discountAmount || 0;
  const totalDiscountAmount = weekdayDiscountAmount + couponDiscountAmount;
  const finalPrice = Math.max(0, currentSlotPrice - couponDiscountAmount);

  // Apply Coupon
  const handleApplyCoupon = async () => {
    if (!formData.couponCode) {
      toast.error("কুপন কোড প্রবেশ করুন");
      return;
    }

    setVerifyingCoupon(true);
    try {
      const response = await fetch(
        `/api/coupons?code=${formData.couponCode}&amount=${currentSlotPrice}`
      );
      const data = await response.json();

      if (response.ok && data.valid) {
        setCouponData(data.coupon);
        toast.success(`কুপন প্রয়োগ হয়েছে! ৳${data.coupon.discountAmount} ছাড় পেয়েছেন`);
      } else {
        toast.error(data.message || "অবৈধ কুপন কোড");
        setCouponData(null);
      }
    } catch (error) {
      toast.error("কুপন যাচাইকরণে সমস্যা হয়েছে");
      setCouponData(null);
    } finally {
      setVerifyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponData(null);
    setFormData((prev) => ({ ...prev, couponCode: "" }));
    toast.success("কুপন সরিয়ে দেওয়া হয়েছে");
  };

  // Validate form
  const validateForm = () => {
    const newErrors = {};

    if (!formData.bookingDate) newErrors.bookingDate = "তারিখ নির্বাচন করুন";
    if (!formData.timeSlot) newErrors.timeSlot = "সময় স্লট নির্বাচন করুন";
    if (!formData.paymentType) newErrors.paymentType = "পেমেন্ট মাধ্যম নির্বাচন করুন";

    if (isStaff || isGuest) {
      if (!formData.bookingForName?.trim()) newErrors.bookingForName = "আপনার নাম প্রয়োজন";
      if (!formData.bookingForPhone?.trim()) newErrors.bookingForPhone = "আপনার ফোন নম্বর প্রয়োজন";
    }

    if (formData.paymentType === "advance" && formData.advanceAmount < MIN_ADVANCE) {
      newErrors.advanceAmount = `সর্বনিম্ন অগ্রিম পেমেন্ট ৳${MIN_ADVANCE}`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Submit Booking
  const handleSubmitBooking = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    const result = await Swal.fire({
      title: "বুকিং নিশ্চিত করুন",
      html: `
        <div style="text-align: left; padding: 10px; font-family: sans-serif;">
          <p style="margin: 6px 0;"><strong>অ্যারেনা:</strong> ${ARENA_NAME}</p>
          <p style="margin: 6px 0;"><strong>তারিখ:</strong> ${new Date(formData.bookingDate).toLocaleDateString("bn-BD")}</p>
          <p style="margin: 6px 0;"><strong>সময় স্লট:</strong> ${formData.timeSlot}</p>
          <p style="margin: 6px 0;"><strong>পেমেন্ট:</strong> ${formData.paymentType === "cod" ? "ক্যাশ অন বুকিং" : "বিকাশ এডভান্স"}</p>
          <p style="margin-top: 12px; border-top: 1px solid #eee; padding-top: 10px;">
            <strong>এখন প্রদীয় পরিমাণ:</strong> 
            <span style="color: #28a745; font-size: 1.2rem; font-weight: bold;">
              ৳${formData.paymentType === "cod"
                ? Number(formData.cashAmount || 0).toLocaleString()
                : Number(formData.advanceAmount || 0).toLocaleString()}
            </span>
          </p>
        </div>
      `,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "হ্যাঁ, বুকিং কনফার্ম করুন",
      cancelButtonText: "বাতিল",
      confirmButtonColor: "#10b981",
      cancelButtonColor: "#6b7280",
    });

    if (!result.isConfirmed) return;

    setSubmitting(true);

    try {
      const bookingData = {
        arenaName: ARENA_NAME,
        bookingDate: formData.bookingDate,
        timeSlot: formData.timeSlot,
        notes: formData.notes,
        paymentType: formData.paymentType,
        cashAmount: Number(formData.cashAmount || 0),
        paidAmount:
          formData.paymentType === "cod"
            ? Number(formData.cashAmount || 0)
            : formData.advanceAmount,
        totalAmount:
          formData.paymentType === "advance"
            ? formData.advanceAmount
            : formData.paymentType === "cod"
              ? Number(formData.cashAmount || 0)
              : finalPrice,
        finalPrice: finalPrice,
        originalAmount: slotBasePrice,
        couponCode: couponData?.code || null,
        discountAmount: totalDiscountAmount,
        bookingByRole: session?.user?.role || "GUEST",
        ...((isStaff || isGuest) && {
          bookingForName: formData.bookingForName,
          bookingForPhone: formData.bookingForPhone,
        }),
        ...(!isStaff && !isGuest && {
          bookingForName: session?.user?.name,
          bookingForPhone: session?.user?.phone,
        }),
      };

      if (formData.paymentType === "cod") {
        const response = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...bookingData,
            paymentMethod: "COD",
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          toast.error(data.error || "বুকিং ব্যর্থ হয়েছে");
          setSubmitting(false);
          return;
        }

        Swal.fire({
          icon: "success",
          title: "বুকিং সফল হয়েছে!",
          text: "আপনার স্লটটি সফলভাবে বুক করা হয়েছে।",
          timer: 2000,
          showConfirmButton: false,
        });

        handleCloseModal();
        fetchSlots(selectedDate);
        const redirectPath = isGuest ? "/?status=success" : "/dashboard";
        setTimeout(() => router.push(redirectPath), 2000);
        return;
      }

      const response = await fetch("/api/bkash/create-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: bookingData.totalAmount,
          bookingData: bookingData,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "বিকাশ পেমেন্ট শুরু করা যায়নি");

      if (data.bkashURL) {
        window.location.href = data.bkashURL;
        return;
      }
    } catch (error) {
      console.error("Booking error:", error);
      toast.error(error.message || "বুকিং তৈরিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setSubmitting(false);
    }
  };

  // Generate 7 Quick Date Selection Tabs matching City Turf Cafe style
  const getQuickDates = () => {
    const dates = [];
    const todayStr = getTodayStr();
    const [yStr, mStr, dStr] = todayStr.split("-").map(Number);
    const startDate = new Date(yStr, mStr - 1, dStr);
    const weekDaysBn = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহ", "শুক্র", "শনি"];
    const monthNamesBn = [
      "জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন",
      "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"
    ];

    for (let i = 0; i < 31; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);

      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateStr = `${year}-${month}-${day}`;

      const dayNum = d.getDate();
      const dayOfWeek = d.getDay();
      const monthIdx = d.getMonth();

      let bigText = "";
      let subText = "";

      if (i === 0) {
        bigText = "আজ";
        subText = `${monthNamesBn[monthIdx]} ${convertToBengaliDigits(dayNum)}`;
      } else if (i === 1) {
        bigText = "কাল";
        subText = `${weekDaysBn[dayOfWeek]} ${convertToBengaliDigits(dayNum)}`;
      } else {
        bigText = convertToBengaliDigits(dayNum);
        subText = weekDaysBn[dayOfWeek];
      }

      dates.push({
        dateStr,
        bigText,
        subText,
        isWeekend: dayOfWeek === 5 || dayOfWeek === 6,
      });
    }
    return dates;
  };

  const quickDates = getQuickDates();

  // Helper to format slot time range (e.g., "6:00 am to 7:30 am")
  const formatSlotTime = (slotStr) => {
    if (!slotStr) return "";
    const parts = slotStr.split(" to ");
    if (parts.length < 2) return slotStr;

    const formatSingleTime = (timeStr) => {
      const match = timeStr.match(/(\d+):(\d+)(am|pm)/i);
      if (!match) return timeStr.trim();
      const h = parseInt(match[1], 10);
      const m = match[2];
      const p = match[3].toLowerCase();
      return `${h}:${m} ${p}`;
    };

    return `${formatSingleTime(parts[0])} to ${formatSingleTime(parts[1])}`;
  };

  // Group slots into Din (Day), Bikel (Afternoon), and Raat (Night)
  const dinSlots = [];
  const daySlot = [];
  const bikelSlots = [];
  const raatSlots = [];

  slots.forEach((item) => {
    const [startTime] = item.slot.split(" to ");
    const match = startTime.match(/(\d+):(\d+)(am|pm)/i);
    let hour = 0;
    if (match) {
      hour = parseInt(match[1], 10);
      const period = match[3].toLowerCase();
      if (period === "pm" && hour !== 12) hour += 12;
      if (period === "am" && hour === 12) hour = 0;
    }

    if (hour >= 6 && hour < 10) {
      dinSlots.push(item);
    } else if (hour >= 10 && hour < 14) {
      daySlot.push(item);
    } else if (hour >= 14 && hour < 17) {
      bikelSlots.push(item);
    } else {
      raatSlots.push(item);
    }
  });

  // Find first available/upcoming slot index in dinSlots for placing "এখন 10:48 am" bar
  const firstAvailableDinIndex = dinSlots.findIndex(
    (s) => s.status !== "past" && s.status !== "blocked"
  );

  const selectedDayType = getDayType(selectedDate);
  const isSelectedWeekend = selectedDayType === "friday" || selectedDayType === "saturday";
  const dinSamplePrice = getSlotPriceDetails("06:00am to 07:30am", selectedDate).finalPrice;
  const raatSamplePrice = getSlotPriceDetails("04:30pm to 06:00pm", selectedDate).finalPrice;

  return (
    <div className="city-turf-wrapper">
      {/* Background soccer pitch circle accent */}
      <div className="pitch-circle-bg"></div>

      <div className="city-turf-grid">
        {/* LEFT COLUMN: HERO BRANDING & PRICING INFO */}
        <div className="brand-hero-panel">
          <div className="hero-top-tag">
            ফোউজদারী মোড়, জামালপুর • ২৪ ঘণ্টা খোলা
          </div>

          <h1 className="hero-title">
            টার্ফ স্টেশন <br />
            <span className="brand-and-pill">জামালপুর</span>
          </h1>

          {/* <p className="hero-subtitle">
            ৭-এ-সাইড ফুটসাল গ্রাউন্ড • ডার্কলাইটে সজ্জিত
          </p> */}

          <div className="hero-price-card">
            <div className="price-item">
              <span>মর্নিং সেশন (06:00am – 10:20am)</span>
              <span className="price-dots"></span>
              <span className="price-val">৳১৫০০ <span style={{ fontSize: "11px", fontWeight: "normal", opacity: 0.8 }}>(ছুটি ৳১৭০০)</span></span>
            </div>

            <div className="price-item">
              <span>ডে সেশন (10:30am – 02:50pm)</span>
              <span className="price-dots"></span>
              <span className="price-val">৳১৪০০ <span style={{ fontSize: "11px", fontWeight: "normal", opacity: 0.8 }}>(ছুটি ৳১৬০০)</span></span>
            </div>

            <div className="price-item">
              <span>ইভিনিং সেশন (03:00pm – 05:50pm)</span>
              <span className="price-dots"></span>
              <span className="price-val">৳১৫০০ <span style={{ fontSize: "11px", fontWeight: "normal", opacity: 0.8 }}>(ছুটি ৳১৭০০)</span></span>
            </div>

            <div className="price-item">
              <span>নাইট সেশন (06:00pm – 05:50am)</span>
              <span className="price-dots"></span>
              <span className="price-val">৳২২০০ <span style={{ fontSize: "11px", fontWeight: "normal", opacity: 0.8 }}>(ছুটি ৳২৫০০)</span></span>
            </div>

            <div className="price-item">
              <span>অ্যাডভান্স (বিকাশ)</span>
              <span className="price-dots"></span>
              <span className="price-val red">৳৫০০</span>
            </div>
          </div>

          <div className="hero-qr-card">
            <div className="qr-icon-wrap">
              <Image
                src={qrCodeImg}
                alt="Turf Station Jamalpur Booking QR"
                width={52}
                height={52}
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
            <div className="qr-text">
              ফোনে বুক করতে <br />
              <strong style={{ fontSize: "14px", color: "#fff" }}>QR স্ক্যান করুন</strong>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: MAIN SLOT BOOKING APP CONTAINER */}
        <div className="turf-booking-card">
          {/* Card Top Bar */}
          <div className="card-header-bar">
            <div className="live-badge">
              <span className="live-dot"></span> লাইভ
            </div>

            <Link href={session?.user ? "/dashboard" : "/signin"} className="my-bookings-link">
              আমার বুকিং ➔
            </Link>
          </div>

          {/* MOBILE ONLY BRAND HERO HEADER (hidden on desktop like city-turf-cafe) */}
          <div className="mobile-brand-header">
            <div className="mobile-hero-tag">
              ফোউজদারী মোড়, জামালপুর • ২৪ ঘণ্টা খোলা
            </div>
            <h2 className="mobile-hero-title">
              টার্ফ স্টেশন <span className="mobile-brand-pill">জামালপুর</span>
            </h2>
            <p className="mobile-hero-sub">
              ৭-এ-সাইড ফুটসাল গ্রাউন্ড • ডার্কলাইটে সজ্জিত
            </p>
          </div>

          {/* Date Picker Header ("তারিখ") */}
          <div className="date-selector-section">
            <div className="date-label-title">তারিখ</div>

            <div className="date-tabs-row">
              {quickDates.map((item) => {
                const isActive = selectedDate === item.dateStr;
                return (
                  <button
                    key={item.dateStr}
                    type="button"
                    className={`date-tab-item ${isActive ? "active" : ""}`}
                    onClick={() => setSelectedDate(item.dateStr)}
                  >
                    <span className="tab-big">{item.bigText}</span>
                    <span className="tab-sub">{item.subText}</span>
                  </button>
                );
              })}
            </div>

            <div className="date-price-banner">
              <span className={`holiday-tag ${isSelectedWeekend ? "weekend" : ""}`}>
                {selectedDayType === "friday"
                  ? "শুক্রবার (Weekend)"
                  : selectedDayType === "saturday"
                  ? "শনিবার (Weekend)"
                  : "সাধারণ দিন"}
              </span>
              <span>
                রেট — দিন ৳{convertToBengaliDigits(dinSamplePrice)} • রাত ৳{convertToBengaliDigits(raatSamplePrice)}
              </span>
            </div>
          </div>

          {/* Slots Content Area */}
          {loadingSlots ? (
            <div className="slots-loading-state">
              <div className="spinner"></div>
              <p>স্লটের সময়সূচী লোড হচ্ছে...</p>
            </div>
          ) : slots.length === 0 ? (
            <div className="slots-empty-state">
              <AlertCircle size={36} color="#f59e0b" />
              <p>এই তারিখে কোনো স্লট পাওয়া যায়নি</p>
            </div>
          ) : (
            <div className="time-sections-container">
              {/* 1. DIN (MORNING) SECTION */}
              <div className="time-section-block">
                <div className="section-title-row">
                  <span className="section-name">মর্নিং সেশন</span>
                  <span className="section-subinfo">6:00 am – 10:30 am • ৳{convertToBengaliDigits(dinSamplePrice)}/স্লট</span>
                </div>

                <div className="slots-category-list">
                  {dinSlots.map((item, index) => {
                    const priceInfo = getSlotPriceDetails(item.slot);
                    const formattedTime = formatSlotTime(item.slot);
                    const isBlocked = item.status === "blocked" || isMaintenanceBlockedSlot(selectedDate, item.slot);
                    const isAvailable = !isBlocked && item.status === "available";
                    const isBooked = !isBlocked && item.status === "booked";
                    const isPast = !isBlocked && item.status === "past";
                    const isToday = selectedDate === getTodayStr();

                    const showTimeIndicator =
                      isToday && index === firstAvailableDinIndex && currentTimeStr;

                    return (
                      <React.Fragment key={item.slot}>
                        {showTimeIndicator && (
                          <div className="current-time-indicator">
                            <span className="current-time-badge">এখন {currentTimeStr}</span>
                            <div className="current-time-line"></div>
                          </div>
                        )}

                        {isPast ? (
                          <div className="slot-row-item past">
                            <div className="slot-row-left">
                              <span className="slot-time-bold">{formattedTime}</span>
                            </div>
                            <div className="slot-row-dots"></div>
                            <span className="past-text">শেষ</span>
                          </div>
                        ) : isBooked ? (
                          <div className="slot-row-item booked">
                            <div className="slot-row-left">
                              <span className="slot-time-bold">{formattedTime}</span>
                              <span className="booked-text">
                                বুকড - {item.bookedForName || "অন্যজন"}
                              </span>
                            </div>
                            <div className="slot-row-dots"></div>
                            <span className="cross-icon">✕</span>
                          </div>
                        ) : (
                          <div className="slot-row-item available">
                            <div className="slot-row-left">
                              <span className="slot-time-bold">{formattedTime}</span>
                              <span className="slot-avail-text">
                                ফাঁকা <span className="slot-capacity">৮০ মিনিট</span>
                              </span>
                            </div>

                            <div className="slot-row-dots"></div>

                            <div className="slot-row-right">
                              <span className="slot-price-num">
                                ৳{convertToBengaliDigits(priceInfo.finalPrice)}
                              </span>
                              <button
                                type="button"
                                className="slot-book-btn"
                                onClick={() => handleOpenBookingModal(item)}
                              >
                                বুক করুন ➔
                              </button>
                            </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* 2. DIN (DAY) SECTION */}
              <div className="time-section-block">
                <div className="section-title-row">
                  <span className="section-name">ডে সেশন</span>
                  <span className="section-subinfo">10:30 am – 02:50 pm • ৳{convertToBengaliDigits(dinSamplePrice)}/স্লট</span>
                </div>

                <div className="slots-category-list">
                  {daySlot.map((item, index) => {
                    const priceInfo = getSlotPriceDetails(item.slot);
                    const formattedTime = formatSlotTime(item.slot);
                    const isBlocked = item.status === "blocked" || isMaintenanceBlockedSlot(selectedDate, item.slot);
                    const isAvailable = !isBlocked && item.status === "available";
                    const isBooked = !isBlocked && item.status === "booked";
                    const isPast = !isBlocked && item.status === "past";
                    const isToday = selectedDate === getTodayStr();

                    const showTimeIndicator =
                      isToday && index === firstAvailableDinIndex && currentTimeStr;

                    return (
                      <React.Fragment key={item.slot}>
                        {showTimeIndicator && (
                          <div className="current-time-indicator">
                            <span className="current-time-badge">এখন {currentTimeStr}</span>
                            <div className="current-time-line"></div>
                          </div>
                        )}

                        {isPast ? (
                          <div className="slot-row-item past">
                            <div className="slot-row-left">
                              <span className="slot-time-bold">{formattedTime}</span>
                            </div>
                            <div className="slot-row-dots"></div>
                            <span className="past-text">শেষ</span>
                          </div>
                        ) : isBooked ? (
                          <div className="slot-row-item booked">
                            <div className="slot-row-left">
                              <span className="slot-time-bold">{formattedTime}</span>
                              <span className="booked-text">
                                বুকড - {item.bookedForName || "অন্যজন"}
                              </span>
                            </div>
                            <div className="slot-row-dots"></div>
                            <span className="cross-icon">✕</span>
                          </div>
                        ) : (
                          <div className="slot-row-item available">
                            <div className="slot-row-left">
                              <span className="slot-time-bold">{formattedTime}</span>
                              <span className="slot-avail-text">
                                ফাঁকা <span className="slot-capacity">৮০ মিনিট</span>
                              </span>
                            </div>

                            <div className="slot-row-dots"></div>

                            <div className="slot-row-right">
                              <span className="slot-price-num">
                                ৳{convertToBengaliDigits(priceInfo.finalPrice)}
                              </span>
                              <button
                                type="button"
                                className="slot-book-btn"
                                onClick={() => handleOpenBookingModal(item)}
                              >
                                বুক করুন ➔
                              </button>
                            </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* 3. BIKEL (EVENING) SECTION */}
              {bikelSlots.length > 0 && (
                <div className="time-section-block">
                  <div className="section-title-row">
                    <span className="section-name">ইভিনিং সেশন</span>
                    <span className="section-subinfo">3:00 pm – 5:50 pm • ৳{convertToBengaliDigits(raatSamplePrice)}/স্লট</span>
                  </div>

                  <div className="slots-category-list">
                    {bikelSlots.map((item) => {
                      const priceInfo = getSlotPriceDetails(item.slot);
                      const formattedTime = formatSlotTime(item.slot);
                      const isBlocked = item.status === "blocked" || isMaintenanceBlockedSlot(selectedDate, item.slot);
                      const isAvailable = !isBlocked && item.status === "available";
                      const isBooked = !isBlocked && item.status === "booked";
                      const isPast = !isBlocked && item.status === "past";

                      return (
                        <React.Fragment key={item.slot}>
                          {isPast ? (
                            <div className="slot-row-item past">
                              <div className="slot-row-left">
                                <span className="slot-time-bold">{formattedTime}</span>
                              </div>
                              <div className="slot-row-dots"></div>
                              <span className="past-text">শেষ</span>
                            </div>
                          ) : isBooked ? (
                            <div className="slot-row-item booked">
                              <div className="slot-row-left">
                                <span className="slot-time-bold">{formattedTime}</span>
                                <span className="booked-text">
                                  বুকড - {item.bookedForName || "অন্যজন"}
                                </span>
                              </div>
                              <div className="slot-row-dots"></div>
                              <span className="cross-icon">✕</span>
                            </div>
                          ) : (
                            <div className="slot-row-item available">
                              <div className="slot-row-left">
                                <span className="slot-time-bold">{formattedTime}</span>
                                <span className="slot-avail-text">
                                  ফাঁকা <span className="slot-capacity">৮০ মিনিট</span>
                                </span>
                              </div>

                              <div className="slot-row-dots"></div>

                              <div className="slot-row-right">
                                <span className="slot-price-num">
                                  ৳{convertToBengaliDigits(priceInfo.finalPrice)}
                                </span>
                                <button
                                  type="button"
                                  className="slot-book-btn"
                                  onClick={() => handleOpenBookingModal(item)}
                                >
                                  বুক করুন ➔
                                </button>
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. RAAT (NIGHT) SECTION */}
              {raatSlots.length > 0 && (
                <div className="time-section-block">
                  <div className="section-title-row">
                    <span className="section-name">নাইট সেশন</span>
                    <span className="section-subinfo">6:00 pm – 5:50 am • ৳{convertToBengaliDigits(raatSamplePrice)}/স্লট</span>
                  </div>

                  <div className="slots-category-list">
                    {raatSlots.map((item) => {
                      const priceInfo = getSlotPriceDetails(item.slot);
                      const formattedTime = formatSlotTime(item.slot);
                      const isBlocked = item.status === "blocked" || isMaintenanceBlockedSlot(selectedDate, item.slot);
                      const isAvailable = !isBlocked && item.status === "available";
                      const isBooked = !isBlocked && item.status === "booked";
                      const isPast = !isBlocked && item.status === "past";

                      return (
                        <React.Fragment key={item.slot}>
                          {isPast ? (
                            <div className="slot-row-item past">
                              <div className="slot-row-left">
                                <span className="slot-time-bold">{formattedTime}</span>
                              </div>
                              <div className="slot-row-dots"></div>
                              <span className="past-text">শেষ</span>
                            </div>
                          ) : isBooked ? (
                            <div className="slot-row-item booked">
                              <div className="slot-row-left">
                                <span className="slot-time-bold">{formattedTime}</span>
                                <span className="booked-text">
                                  বুকড - {item.bookedForName || "অন্যজন"}
                                </span>
                              </div>
                              <div className="slot-row-dots"></div>
                              <span className="cross-icon">✕</span>
                            </div>
                          ) : (
                            <div className="slot-row-item available">
                              <div className="slot-row-left">
                                <span className="slot-time-bold">{formattedTime}</span>
                                <span className="slot-avail-text">
                                  ফাঁকা <span className="slot-capacity">৮০ মিনিট</span>
                                </span>
                              </div>

                              <div className="slot-row-dots"></div>

                              <div className="slot-row-right">
                                <span className="slot-price-num">
                                  ৳{convertToBengaliDigits(priceInfo.finalPrice)}
                                </span>
                                <button
                                  type="button"
                                  className="slot-book-btn"
                                  onClick={() => handleOpenBookingModal(item)}
                                >
                                  বুক করুন ➔
                                </button>
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Card Bottom Footer Notice */}
          <div className="card-footer-note">
            ব্যবসায়িক দিন 6.00 am — 6.00 am | রেট বদলের সময় 5.00 pm
          </div>
        </div>
      </div>

      {/* BOOKING MODAL POPUP */}
      {isModalOpen && selectedSlot && (
        <div className="modal-backdrop" onClick={handleCloseModal}>
          <div className="modal-content-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-pill-bar"></div>

            <button type="button" className="modal-close-btn" onClick={handleCloseModal}>
              <X size={20} />
            </button>

            <div className="modal-slot-header">
              <div className="modal-slot-time-row">
                <h2 className="modal-slot-time">{selectedSlot.slot}</h2>
                <div className="modal-slot-price">
                  ৳{convertToBengaliDigits(currentSlotPrice)}
                </div>
              </div>
              <div className="modal-slot-subtitle">
                📅 {formatBengaliDate(selectedDate)} ({selectedDate === getTodayStr() ? "আজ" : "স্লট"}) • ৮০ মিনিট
              </div>
            </div>

            <form className="modal-booking-form" onSubmit={handleSubmitBooking}>
              {(isStaff || isGuest) && (
                <>
                  <div className="modal-input-group">
                    <div className="modal-input-wrapper">
                      <User size={18} className="input-field-icon" />
                      <input
                        type="text"
                        name="bookingForName"
                        className="modal-input"
                        placeholder="আপনার নাম"
                        value={formData.bookingForName}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    {errors.bookingForName && (
                      <span className="modal-error-text">{errors.bookingForName}</span>
                    )}
                  </div>

                  <div className="modal-input-group">
                    <div className="modal-input-wrapper">
                      <Phone size={18} className="input-field-icon" />
                      <input
                        type="text"
                        name="bookingForPhone"
                        className="modal-input"
                        placeholder="01XXXXXXXXX"
                        value={formData.bookingForPhone}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    {errors.bookingForPhone && (
                      <span className="modal-error-text">{errors.bookingForPhone}</span>
                    )}
                  </div>
                </>
              )}

              {/* Payment Methods */}
              <div className="modal-payment-section">
                <label className="modal-section-label">পেমেন্ট মাধ্যম:</label>

                <div className="modal-payment-options">
                  <label className={`modal-payment-option-card ${formData.paymentType === "advance" ? "active" : ""}`}>
                    <input
                      type="radio"
                      name="paymentType"
                      value="advance"
                      checked={formData.paymentType === "advance"}
                      onChange={handleChange}
                    />
                    <div className="payment-option-content">
                      <span className="payment-option-title">বিকাশে অ্যাডভান্স (সর্বনিম্ন ৳{MIN_ADVANCE})</span>
                    </div>
                    <Image src={bkashLogo} alt="bKash" width={32} height={32} className="payment-logo" />
                  </label>

                  {canUseCOD && (
                    <label className={`modal-payment-option-card ${formData.paymentType === "cod" ? "active" : ""}`}>
                      <input
                        type="radio"
                        name="paymentType"
                        value="cod"
                        checked={formData.paymentType === "cod"}
                        onChange={handleChange}
                      />
                      <div className="payment-option-content">
                        <span className="payment-option-title">ক্যাশ অন বুকিং</span>
                      </div>
                    </label>
                  )}
                </div>
              </div>

              {/* Advance Amount Custom Input */}
              {formData.paymentType === "advance" && (
                <div className="modal-input-group">
                  <label className="modal-field-label">অ্যাডভান্সের পরিমাণ (৳):</label>
                  <div className="modal-input-wrapper">
                    <span className="input-field-icon" style={{ color: "#10b981", fontWeight: "bold", fontSize: "16px" }}>৳</span>
                    <input
                      type="number"
                      min={MIN_ADVANCE}
                      name="advanceAmount"
                      className="modal-input"
                      value={formData.advanceAmount}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setFormData((prev) => ({ ...prev, advanceAmount: val }));
                        if (val < MIN_ADVANCE) {
                          setErrors((prev) => ({
                            ...prev,
                            advanceAmount: `অ্যাডভান্স ন্যূনতম ৳${MIN_ADVANCE} হতে হবে`,
                          }));
                        } else {
                          setErrors((prev) => ({ ...prev, advanceAmount: "" }));
                        }
                      }}
                    />
                  </div>
                  {errors.advanceAmount && (
                    <span className="modal-error-text">{errors.advanceAmount}</span>
                  )}
                </div>
              )}

              {/* COD Cash Amount Input for Admins */}
              {formData.paymentType === "cod" && canEnterCashAmount && (
                <div className="modal-input-group">
                  <label className="modal-field-label">ক্যাশ পেমেন্ট পরিমাণ (৳):</label>
                  <div className="modal-input-wrapper">
                    <span className="input-field-icon" style={{ color: "#10b981", fontWeight: "bold", fontSize: "16px" }}>৳</span>
                    <input
                      type="number"
                      name="cashAmount"
                      className="modal-input"
                      placeholder="ক্যাশ পরিমাণ লিখুন"
                      value={formData.cashAmount}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              )}

              {/* Coupon Code Section */}
              <div className="modal-input-group">
                <label className="modal-field-label">কুপন কোড (ঐচ্ছিক):</label>
                <div className="coupon-input-flex">
                  <div className="modal-input-wrapper flex-1">
                    <Tag size={16} className="input-field-icon" />
                    <input
                      type="text"
                      name="couponCode"
                      className="modal-input text-uppercase"
                      placeholder="কুপন কোড থাকলে দিন"
                      value={formData.couponCode}
                      onChange={handleChange}
                      disabled={!!couponData}
                    />
                  </div>

                  {!couponData ? (
                    <button
                      type="button"
                      className="modal-apply-btn"
                      onClick={handleApplyCoupon}
                      disabled={verifyingCoupon || !formData.couponCode}
                    >
                      {verifyingCoupon ? "যাচাই..." : "প্রয়োগ"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="modal-remove-btn"
                      onClick={handleRemoveCoupon}
                    >
                      সরান
                    </button>
                  )}
                </div>

                {couponData && (
                  <div className="coupon-success-alert">
                    ✓ কুপন যুক্ত হয়েছে: {couponData.description} (ছাড়: ৳{couponData.discountAmount})
                  </div>
                )}
              </div>

              {/* Notes Input */}
              <div className="modal-input-group">
                <div className="modal-input-wrapper">
                  <FileText size={18} className="input-field-icon" />
                  <input
                    type="text"
                    name="notes"
                    className="modal-input"
                    placeholder="বিশেষ কোনো নোট বা অনুরোধ (ঐচ্ছিক)"
                    value={formData.notes}
                    onChange={handleChange}
                  />
                </div>
              </div>

              {/* Summary box */}
              <div className="modal-summary-box">
                <div className="summary-row">
                  <span>স্লট মূল মূল্য:</span>
                  <span>
                    ৳{convertToBengaliDigits(slotBasePrice)}
                  </span>
                </div>

                {couponData && (
                  <div className="summary-row discount-row">
                    <span>কুপন ছাড়:</span>
                    <span style={{ color: '#ff3b60', fontWeight: 'bold' }}>- ৳{convertToBengaliDigits(couponDiscountAmount)}</span>
                  </div>
                )}

                <div className="summary-row highlight-row">
                  <span>মোট পরিশোধযোগ্য স্লট মূল্য:</span>
                  <span className="payable-price">
                    ৳{convertToBengaliDigits(finalPrice)}
                  </span>
                </div>

                {formData.paymentType === "advance" && (
                  <div className="summary-row" style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #143624' }}>
                    <span>এখন প্রদীয় অগ্রিম:</span>
                    <span style={{ fontWeight: 'bold', color: '#ff3b60' }}>
                      ৳{convertToBengaliDigits(Number(formData.advanceAmount || 0))}
                    </span>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="modal-hold-submit-btn"
              >
                {submitting ? "প্রসেসিং হচ্ছে..." : "বুকিং নিশ্চিত করুন"}
              </button>

              <p className="modal-footer-disclaimer">
                পেমেন্ট সম্পন্ন হলে আপনার স্লট বুকিং সাথে সাথে নিশ্চিত হবে
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
