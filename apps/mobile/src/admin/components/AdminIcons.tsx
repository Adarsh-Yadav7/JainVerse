import type { ColorValue } from "react-native";
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  FileText,
  Flag,
  Images,
  LayoutDashboard,
  LayoutGrid,
  Map,
  MoreVertical,
  Plus,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from "lucide-react-native";
import { adminColors } from "@/src/admin/theme";

export type AdminIconProps = {
  color?: ColorValue;
  size?: number;
  strokeWidth?: number;
};

export function OverviewIcon({
  color = adminColors.mutedForeground,
  size = 19,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <LayoutDashboard color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function OrganisersIcon({
  color = adminColors.mutedForeground,
  size = 19,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Users color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function YatrasIcon({
  color = adminColors.mutedForeground,
  size = 19,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Map color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function MoreGridIcon({
  color = adminColors.mutedForeground,
  size = 19,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <LayoutGrid color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function BellOutlineIcon({
  color = adminColors.deepPurple,
  size = 19,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Bell color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function SearchOutlineIcon({
  color = adminColors.mutedForeground,
  size = 16,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Search color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function PlusIcon({
  color = adminColors.primaryForeground,
  size = 15,
  strokeWidth = 2.1,
}: AdminIconProps) {
  return <Plus color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function CloseIcon({
  color = adminColors.mutedForeground,
  size = 16,
  strokeWidth = 2,
}: AdminIconProps) {
  return <X color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function ChevronLeftIcon({
  color = adminColors.deepPurple,
  size = 18,
  strokeWidth = 2,
}: AdminIconProps) {
  return <ArrowLeft color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function ChevronRightIcon({
  color = adminColors.mutedForeground,
  size = 16,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <ChevronRight color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function MoreDotsIcon({
  color = adminColors.mutedForeground,
  size = 17,
  strokeWidth = 2,
}: AdminIconProps) {
  return <MoreVertical color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function SlidersIcon({
  color = adminColors.foreground,
  size = 15,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <SlidersHorizontal color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function ShieldOutlineIcon({
  color = adminColors.primary,
  size = 17,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Shield color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function WalletOutlineIcon({
  color = adminColors.primary,
  size = 17,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Wallet color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function FlagOutlineIcon({
  color = adminColors.warning,
  size = 17,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Flag color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function DocumentOutlineIcon({
  color = adminColors.primary,
  size = 17,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <FileText color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function CheckOutlineIcon({
  color = adminColors.success,
  size = 15,
  strokeWidth = 2.2,
}: AdminIconProps) {
  return <Check color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function ImagesOutlineIcon({
  color = adminColors.primary,
  size = 17,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Images color={color as string} size={size} strokeWidth={strokeWidth} />;
}

export function SettingsOutlineIcon({
  color = adminColors.primary,
  size = 17,
  strokeWidth = 1.9,
}: AdminIconProps) {
  return <Settings color={color as string} size={size} strokeWidth={strokeWidth} />;
}
